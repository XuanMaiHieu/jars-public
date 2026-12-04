import { describe, expect, it } from "vitest";
import { base64Decode, base64urlEncode, utf8 } from "./base64url";
import { SheetsError } from "./errors";
import { fakeFetch } from "./fake-fetch";
import { createBigIntRs256Signer, parseRsaPrivateKeyPem } from "./rs256";
import { TEST_ONLY_PRIVATE_KEY_PEM } from "./test-key";
import {
  REFRESH_MARGIN_MS,
  ServiceAccountTokenProvider,
  SHEETS_SCOPE,
  TOKEN_URL,
} from "./token-provider";

const EMAIL = "jars-test@example.iam.gserviceaccount.com";
const OK = { status: 200, json: { access_token: "tok-1", expires_in: 3600 } };

function make(handler = () => OK as never, start = 1_700_000_000_000) {
  let t = start;
  const f = fakeFetch(handler);
  const provider = new ServiceAccountTokenProvider({
    clientEmail: EMAIL,
    privateKeyPem: TEST_ONLY_PRIVATE_KEY_PEM,
    fetch: f.fetch,
    now: () => t,
  });
  return { provider, calls: f.calls, advance: (ms: number) => (t += ms) };
}

describe("base64url / utf8", () => {
  it("encodes RFC 4648 vectors without padding", () => {
    const enc = (s: string) => base64urlEncode(utf8(s));
    expect(enc("")).toBe("");
    expect(enc("f")).toBe("Zg");
    expect(enc("fo")).toBe("Zm8");
    expect(enc("foo")).toBe("Zm9v");
    expect(enc("foob")).toBe("Zm9vYg");
  });
  it("uses the url-safe alphabet", () => {
    expect(base64urlEncode(Uint8Array.from([0xfb, 0xff, 0xfe]))).toBe("-__-");
  });
  it("base64Decode round-trips standard and url-safe input", () => {
    expect([...base64Decode("Zm9vYg==")]).toEqual([...utf8("foob")]);
    expect([...base64Decode("-__-")]).toEqual([0xfb, 0xff, 0xfe]);
  });
  it("utf8 handles 2-, 3- and 4-byte code points", () => {
    expect([...utf8("é€😀")]).toEqual([
      0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80,
    ]);
  });
});

describe("createBigIntRs256Signer", () => {
  it("produces a signature that verifies with the public key (PKCS#1 v1.5)", {
    timeout: 30_000,
  }, () => {
    const sig = createBigIntRs256Signer(TEST_ONLY_PRIVATE_KEY_PEM)("a.b");
    const { n, e } = parseRsaPrivateKeyPem(TEST_ONLY_PRIVATE_KEY_PEM);
    expect(sig.length).toBe(256);
    let s = 0n;
    for (const b of sig) s = (s << 8n) | BigInt(b);
    const em = (s ** e % n).toString(16).padStart(512, "0");
    expect(em.startsWith("0001ffff")).toBe(true);
    expect(em).toContain("003031300d060960864801650304020105000420");
  });
  it("rejects non-ASCII signing input", () => {
    expect(() =>
      createBigIntRs256Signer(TEST_ONLY_PRIVATE_KEY_PEM)("é"),
    ).toThrow("ASCII");
  });
});

describe("ServiceAccountTokenProvider", () => {
  it("exchanges a JWT with the right claims and form body", async () => {
    const { provider, calls } = make();
    expect(await provider.getAccessToken()).toBe("tok-1");
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.url).toBe(TOKEN_URL);
    expect(call?.method).toBe("POST");
    expect(call?.headers["Content-Type"]).toBe(
      "application/x-www-form-urlencoded",
    );
    const body = call?.body ?? "";
    const [grant, assertion] = body.split("&");
    expect(grant).toBe(
      "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer",
    );
    const jwt = (assertion ?? "").replace("assertion=", "");
    const [h, p, sig] = jwt.split(".");
    const dec = (s: string | undefined) =>
      JSON.parse(String.fromCharCode(...base64Decode(s ?? "")));
    expect(dec(h)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(dec(p)).toEqual({
      iss: EMAIL,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URL,
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    });
    expect(sig).toBe(
      base64urlEncode(
        createBigIntRs256Signer(TEST_ONLY_PRIVATE_KEY_PEM)(`${h}.${p}`),
      ),
    );
  });

  it("caches until 5 minutes before expiry, then refreshes", async () => {
    let n = 0;
    const { provider, calls, advance } = make(
      () =>
        ({
          status: 200,
          json: { access_token: `tok-${++n}`, expires_in: 3600 },
        }) as never,
    );
    expect(await provider.getAccessToken()).toBe("tok-1");
    advance(3600_000 - REFRESH_MARGIN_MS - 1);
    expect(await provider.getAccessToken()).toBe("tok-1");
    expect(calls).toHaveLength(1);
    advance(1);
    expect(await provider.getAccessToken()).toBe("tok-2");
    expect(calls).toHaveLength(2);
  });

  it("dedupes concurrent refreshes", async () => {
    const { provider, calls } = make();
    const all = await Promise.all([
      provider.getAccessToken(),
      provider.getAccessToken(),
      provider.getAccessToken(),
    ]);
    expect(all).toEqual(["tok-1", "tok-1", "tok-1"]);
    expect(calls).toHaveLength(1);
  });

  it("allows a retry after a failed refresh and after invalidate()", async () => {
    let fail = true;
    const { provider, calls } = make(
      () => (fail ? { status: 503 } : OK) as never,
    );
    await expect(provider.getAccessToken()).rejects.toMatchObject({
      kind: "SERVER",
      retryable: true,
    });
    fail = false;
    expect(await provider.getAccessToken()).toBe("tok-1");
    provider.invalidate();
    await provider.getAccessToken();
    expect(calls).toHaveLength(3);
  });

  it("maps invalid_grant to AUTH and mentions clock skew", async () => {
    const { provider } = make(
      () => ({ status: 400, json: { error: "invalid_grant" } }) as never,
    );
    const err = await provider.getAccessToken().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SheetsError);
    expect(err).toMatchObject({ kind: "AUTH", retryable: false, status: 400 });
    expect((err as SheetsError).message).toMatch(/invalid_grant/);
    expect((err as SheetsError).message).toMatch(/đồng hồ/);
  });

  it.each([
    [401, "AUTH"],
    [403, "AUTH"],
    [429, "RATE_LIMIT"],
    [500, "SERVER"],
  ])("maps token endpoint HTTP %i to %s", async (status, kind) => {
    const { provider } = make(() => ({ status }) as never);
    await expect(provider.getAccessToken()).rejects.toMatchObject({ kind });
  });

  it("maps a thrown fetch to NETWORK (retryable)", async () => {
    const { provider } = make(
      () => ({ throws: new TypeError("offline") }) as never,
    );
    await expect(provider.getAccessToken()).rejects.toMatchObject({
      kind: "NETWORK",
      retryable: true,
    });
  });

  it("rejects a 200 without access_token as BAD_RESPONSE", async () => {
    const { provider } = make(
      () => ({ status: 200, json: { expires_in: 3600 } }) as never,
    );
    await expect(provider.getAccessToken()).rejects.toMatchObject({
      kind: "BAD_RESPONSE",
    });
  });

  it("never leaks the assertion or key into error messages", async () => {
    const { provider } = make(
      () => ({ status: 400, json: { error: "invalid_grant" } }) as never,
    );
    const err = (await provider
      .getAccessToken()
      .catch((e: unknown) => e)) as Error;
    expect(err.message).not.toMatch(/BEGIN|assertion|eyJ/);
  });
});
