/**
 * Bản dev hay prod (để gắn dải "DEV" lên logo, favicon và tiêu đề tab).
 * - Build web cho máy dev đặt `EXPO_PUBLIC_JARS_ENV=dev` (docs/deploy.md, bản `jars-dev`).
 * - Chạy Metro local (`__DEV__`) cũng tính là dev.
 * - `EXPO_PUBLIC_JARS_ENV=prod` ép tắt kể cả khi `__DEV__`.
 */
export function isDevBuild(
  env: string | undefined,
  devRuntime: boolean,
): boolean {
  const v = env?.trim().toLowerCase();
  if (v === "dev") return true;
  if (v === "prod") return false;
  return devRuntime;
}

/** Literal `process.env.EXPO_PUBLIC_*` để Metro inline lúc build. */
export const IS_DEV_BUILD = isDevBuild(
  process.env.EXPO_PUBLIC_JARS_ENV,
  typeof __DEV__ !== "undefined" && __DEV__,
);

export const DEV_TITLE_PREFIX = "DEV · ";

/** Thêm tiền tố DEV vào tiêu đề tab (giữ nguyên nếu đã có). */
export function devTitle(title: string): string {
  return title.startsWith(DEV_TITLE_PREFIX)
    ? title
    : `${DEV_TITLE_PREFIX}${title}`;
}
