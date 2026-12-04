export type SheetsErrorKind =
  | "AUTH"
  | "RATE_LIMIT"
  | "SERVER"
  | "NETWORK"
  | "HEADER_MISMATCH"
  | "BAD_RESPONSE";

const RETRYABLE: Record<SheetsErrorKind, boolean> = {
  AUTH: false,
  RATE_LIMIT: true,
  SERVER: true,
  NETWORK: true,
  HEADER_MISMATCH: false,
  BAD_RESPONSE: false,
};

export interface SheetsErrorInit {
  status?: number;
  cause?: unknown;
}

/** Typed error for everything the Sheets layer can throw (sync-protocol §3). */
export class SheetsError extends Error {
  readonly kind: SheetsErrorKind;
  /** Worth retrying next cycle with backoff (false: needs a human to fix). */
  readonly retryable: boolean;
  readonly status: number | undefined;

  constructor(
    kind: SheetsErrorKind,
    message: string,
    init: SheetsErrorInit = {},
  ) {
    super(
      message,
      init.cause === undefined ? undefined : { cause: init.cause },
    );
    this.name = "SheetsError";
    this.kind = kind;
    this.retryable = RETRYABLE[kind];
    this.status = init.status;
  }
}

export function isSheetsError(e: unknown): e is SheetsError {
  return e instanceof SheetsError;
}

export const CLOCK_SKEW_HINT =
  "Nếu lỗi lặp lại, kiểm tra đồng hồ thiết bị (lệch giờ gây invalid_grant).";

/** Map an HTTP status of a Sheets REST call to a typed error. */
export function errorFromSheetsStatus(
  status: number,
  what: string,
  reason?: string,
): SheetsError {
  const suffix = reason ? ` (${reason})` : "";
  if (status === 401 || status === 403) {
    return new SheetsError(
      "AUTH",
      `${what}: Google từ chối quyền truy cập (HTTP ${status})${suffix}. Kiểm tra service account đã được chia sẻ Sheet với quyền Editor. ${CLOCK_SKEW_HINT}`,
      { status },
    );
  }
  if (status === 429) {
    return new SheetsError(
      "RATE_LIMIT",
      `${what}: vượt quota (HTTP 429)${suffix}`,
      { status },
    );
  }
  if (status >= 500) {
    return new SheetsError(
      "SERVER",
      `${what}: Google lỗi máy chủ (HTTP ${status})${suffix}`,
      { status },
    );
  }
  return new SheetsError("BAD_RESPONSE", `${what}: HTTP ${status}${suffix}`, {
    status,
  });
}
