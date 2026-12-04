import { ERROR_CODES, JarsError, type JarsErrorCode } from "@jars/core";

export const NETWORK_MESSAGE_VI =
  "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";

/** fetch itself failed (offline, server down, CORS). Message is Vietnamese. */
export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super(NETWORK_MESSAGE_VI, cause !== undefined ? { cause } : undefined);
    this.name = "NetworkError";
  }
}

function isErrorCode(v: unknown): v is JarsErrorCode {
  return (
    typeof v === "string" && (ERROR_CODES as readonly string[]).includes(v)
  );
}

/**
 * Maps the server's `{ error: { code, message, details } }` body (apps/server
 * `onError`) back to a `JarsError`. `message` is the Vietnamese text the server
 * sent; unknown codes / non-JSON bodies (proxy HTML, 502) become `INTERNAL`.
 */
export function errorFromBody(status: number, body: unknown): JarsError {
  const err =
    typeof body === "object" && body !== null
      ? (body as { error?: unknown }).error
      : undefined;
  if (typeof err === "object" && err !== null) {
    const { code, message, details } = err as Record<string, unknown>;
    if (isErrorCode(code)) {
      return new JarsError(
        code,
        typeof message === "string" && message !== "" ? message : undefined,
        { details: details ?? undefined },
      );
    }
  }
  return new JarsError("INTERNAL", `HTTP ${status}`, {
    details: { status },
  });
}

/** The slice of `Response` we use (Hono's `ClientResponse` is not a DOM `Response`). */
export interface RpcResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export async function errorFromResponse(res: RpcResponse): Promise<JarsError> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  return errorFromBody(res.status, body);
}

/** Vietnamese text to show the user for any thrown value. */
export function userMessage(e: unknown): string {
  if (e instanceof JarsError) return e.messageVi;
  if (e instanceof NetworkError) return e.message;
  return "Đã xảy ra lỗi. Vui lòng thử lại.";
}
