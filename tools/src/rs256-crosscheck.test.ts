// ADR 14: the BigInt RS256 signer must be bit-identical to node:crypto.
// RSASSA-PKCS1-v1_5 is deterministic, so equality is the correct assertion.
import { createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { createBigIntRs256Signer } from "@jars/core";
import { describe, expect, it } from "vitest";

const KEYS = 50;

describe("BigInt RS256 signer vs node:crypto", () => {
  it(`matches createSign('RSA-SHA256') for ${KEYS} random RSA-2048 keys and messages`, () => {
    for (let i = 0; i < KEYS; i++) {
      const { privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
      });
      const pem = privateKey.export({
        type: "pkcs8",
        format: "pem",
      }) as string;
      // JWS signing input is ASCII: random base64url-ish text of random length.
      const len = 1 + (randomBytes(1)[0] as number) * 4;
      const msg = randomBytes(len).toString("base64url");

      const expected = createSign("RSA-SHA256").update(msg).sign(privateKey);
      const actual = createBigIntRs256Signer(pem)(msg);

      expect(Buffer.from(actual).equals(expected), `key #${i}`).toBe(true);
    }
  }, 120_000);

  it("also accepts PKCS#1 PEM and matches", { timeout: 30_000 }, () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs1", format: "pem" }) as string;
    const msg = "eyJhbGciOiJSUzI1NiJ9.eyJpc3MiOiJ4In0";
    const expected = createSign("RSA-SHA256").update(msg).sign(privateKey);
    expect(
      Buffer.from(createBigIntRs256Signer(pem)(msg)).equals(expected),
    ).toBe(true);
  });
});
