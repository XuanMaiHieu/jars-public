export const ERROR_CODES = [
  "VALIDATION",
  "NOT_FOUND",
  "CONFLICT",
  "DUPLICATE_NAME",
  "CATEGORY_TYPE_LOCKED",
  "SYNC_NOT_CONFIGURED",
  "SYNC_AUTH",
  "SYNC_NETWORK",
  "SYNC_HEADER_MISMATCH",
  "SYNC_REMOTE",
  "SYNC_BUSY",
  "INTERNAL",
] as const;
export type JarsErrorCode = (typeof ERROR_CODES)[number];

/** Vietnamese message shown to the user, per code. */
export const ERROR_MESSAGES_VI: Record<JarsErrorCode, string> = {
  VALIDATION: "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.",
  NOT_FOUND: "Không tìm thấy dữ liệu.",
  CONFLICT: "Dữ liệu đang xung đột với bản ghi khác.",
  DUPLICATE_NAME: "Đã có danh mục cùng tên.",
  CATEGORY_TYPE_LOCKED:
    "Không thể đổi loại danh mục vì đã có giao dịch thuộc danh mục này.",
  SYNC_NOT_CONFIGURED: "Chưa cấu hình đồng bộ.",
  SYNC_AUTH: "Không đăng nhập được vào Google Sheets. Kiểm tra khoá truy cập.",
  SYNC_NETWORK: "Không kết nối được mạng. Sẽ thử đồng bộ lại sau.",
  SYNC_HEADER_MISMATCH:
    "Cấu trúc Google Sheet không khớp. Kiểm tra tiêu đề cột.",
  SYNC_REMOTE:
    "Google Sheets từ chối yêu cầu (sai mã Sheet hoặc tab đã bị xoá). Sẽ thử lại sau.",
  SYNC_BUSY: "Đang đồng bộ, vui lòng đợi.",
  INTERNAL: "Đã xảy ra lỗi. Vui lòng thử lại.",
};

/** HTTP status the server maps each code to. */
export const ERROR_HTTP_STATUS: Record<JarsErrorCode, number> = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  DUPLICATE_NAME: 409,
  CATEGORY_TYPE_LOCKED: 409,
  SYNC_NOT_CONFIGURED: 409,
  SYNC_AUTH: 502,
  SYNC_NETWORK: 502,
  SYNC_HEADER_MISMATCH: 502,
  SYNC_REMOTE: 502,
  SYNC_BUSY: 409,
  INTERNAL: 500,
};

export class JarsError extends Error {
  readonly code: JarsErrorCode;
  /** Extra machine-readable info (e.g. zod issues). Must be JSON-serialisable. */
  readonly details: unknown;

  constructor(
    code: JarsErrorCode,
    message?: string,
    options?: { details?: unknown; cause?: unknown },
  ) {
    super(
      message ?? code,
      options?.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "JarsError";
    this.code = code;
    this.details = options?.details;
  }

  get messageVi(): string {
    return ERROR_MESSAGES_VI[this.code];
  }

  get httpStatus(): number {
    return ERROR_HTTP_STATUS[this.code];
  }
}

export function isJarsError(e: unknown): e is JarsError {
  return e instanceof JarsError;
}
