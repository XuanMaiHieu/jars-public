import { base64urlEncode, utf8 } from "./base64url";
import { CLOCK_SKEW_HINT, SheetsError } from "./errors";
import type { FetchLike } from "./fetch-like";
import { createBigIntRs256Signer, type Rs256Signer } from "./rs256";

export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
export const TOKEN_URL = "https://oauth2.googleapis.com/token";
/** Refresh this long before the token really expires (sync-protocol §5). */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const JWT_LIFETIME_SEC = 3600;

export interface TokenProvider {
  getAccessToken(): Promise<string>;
  /** Drop the cached token (e.g. after a 401) so the next call re-exchanges. */
  invalidate(): void;
}

export interface ServiceAccountTokenProviderOptions {
  clientEmail: string;
  /** PKCS#8 PEM ("-----BEGIN PRIVATE KEY-----"). */
  privateKeyPem: string;
  fetch: FetchLike;
  /** Epoch milliseconds. */
  now: () => number;
  /** Override the signer (tests / alternative implementations). */
  signer?: Rs256Signer;
}

export function buildJwt(
  clientEmail: string,
  sign: Rs256Signer,
  nowSec: number,
  scope: string = SHEETS_SCOPE,
): string {
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: clientEmail,
    scope,
    aud: TOKEN_URL,
    iat: nowSec,
    exp: nowSec + JWT_LIFETIME_SEC,
  };
  const input = `${base64urlEncode(utf8(JSON.stringify(header)))}.${base64urlEncode(
    utf8(JSON.stringify(claims)),
  )}`;
  return `${input}.${base64urlEncode(sign(input))}`;
}

/** Form-encode by hand: RN's URLSearchParams polyfill is incomplete. */
export function formEncode(body: Record<string, string>): string {
  return Object.entries(body)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null
    ? (v as Record<string, unknown>)
    : {};
}

export class ServiceAccountTokenProvider implements TokenProvider {
  private readonly opts: ServiceAccountTokenProviderOptions;
  private readonly sign: Rs256Signer;
  private cached: { token: string; expiresAtMs: number } | undefined;
  private inflight: Promise<string> | undefined;

  constructor(opts: ServiceAccountTokenProviderOptions) {
    this.opts = opts;
    this.sign = opts.signer ?? createBigIntRs256Signer(opts.privateKeyPem);
  }

  invalidate(): void {
    this.cached = undefined;
  }

  getAccessToken(): Promise<string> {
    const c = this.cached;
    if (c && this.opts.now() < c.expiresAtMs - REFRESH_MARGIN_MS) {
      return Promise.resolve(c.token);
    }
    if (!this.inflight) {
      this.inflight = this.refresh().finally(() => {
        this.inflight = undefined;
      });
    }
    return this.inflight;
  }

  private async refresh(): Promise<string> {
    const nowMs = this.opts.now();
    const jwt = buildJwt(
      this.opts.clientEmail,
      this.sign,
      Math.floor(nowMs / 1000),
    );
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.opts.fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formEncode({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion: jwt,
        }),
      });
    } catch (cause) {
      throw new SheetsError(
        "NETWORK",
        "Không kết nối được tới Google (lấy token).",
        { cause },
      );
    }

    const json = asRecord(await res.json().catch(() => undefined));
    if (!res.ok) {
      const code = typeof json.error === "string" ? json.error : undefined;
      const detail = code ? ` (${code})` : "";
      if (res.status === 429) {
        throw new SheetsError(
          "RATE_LIMIT",
          `Lấy token: vượt quota (HTTP 429)${detail}`,
          { status: 429 },
        );
      }
      if (res.status >= 500) {
        throw new SheetsError(
          "SERVER",
          `Lấy token: Google lỗi máy chủ (HTTP ${res.status})${detail}`,
          { status: res.status },
        );
      }
      const skew =
        code === "invalid_grant"
          ? ` invalid_grant thường do đồng hồ thiết bị lệch giờ (hoặc khoá đã bị thu hồi). ${CLOCK_SKEW_HINT}`
          : "";
      throw new SheetsError(
        "AUTH",
        `Lấy token thất bại (HTTP ${res.status})${detail}.${skew}`,
        { status: res.status },
      );
    }

    const token = json.access_token;
    const expiresIn = json.expires_in;
    if (
      typeof token !== "string" ||
      token === "" ||
      typeof expiresIn !== "number"
    ) {
      throw new SheetsError(
        "BAD_RESPONSE",
        "Lấy token: phản hồi thiếu access_token/expires_in.",
        { status: res.status },
      );
    }
    this.cached = { token, expiresAtMs: nowMs + expiresIn * 1000 };
    return token;
  }
}
