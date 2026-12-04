import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Chuyển các tham chiếu icon/title/manifest trong `dist/index.html` sang bản DEV
 * khi build web với `EXPO_PUBLIC_JARS_ENV=dev`, để iOS/PWA/tab trình duyệt lấy đúng
 * icon có dải "DEV" ngay từ HTML tĩnh (trước khi JS chạy).
 * @param {string} html
 * @returns {string}
 */
export function transformDevIndexHtml(html) {
  return html
    .replaceAll("<title>Jars</title>", "<title>DEV · Jars</title>")
    .replaceAll('href="/favicon.svg"', 'href="/favicon-dev.svg"')
    .replaceAll('href="/favicon-32.png"', 'href="/favicon-32-dev.png"')
    .replaceAll('href="/favicon.ico"', 'href="/favicon-dev.ico"')
    .replaceAll(
      'href="/apple-touch-icon.png"',
      'href="/apple-touch-icon-dev.png"',
    )
    .replaceAll(
      'href="/manifest.webmanifest"',
      'href="/manifest-dev.webmanifest"',
    )
    .replaceAll(
      'name="apple-mobile-web-app-title" content="Jars"',
      'name="apple-mobile-web-app-title" content="Jars DEV"',
    );
}

/**
 * @param {string} distDir
 * @param {string | undefined} [envValue]
 */
export function syncWebDistBrand(
  distDir,
  envValue = process.env.EXPO_PUBLIC_JARS_ENV,
) {
  if (envValue?.trim().toLowerCase() !== "dev") return;
  const indexPath = resolve(distDir, "index.html");
  if (!existsSync(indexPath)) return;

  const html = readFileSync(indexPath, "utf8");
  writeFileSync(indexPath, transformDevIndexHtml(html), "utf8");

  const overrides = [
    ["favicon-dev.ico", "favicon.ico"],
    ["apple-touch-icon-dev.png", "apple-touch-icon.png"],
  ];
  for (const [src, dst] of overrides) {
    const srcPath = resolve(distDir, src);
    if (existsSync(srcPath)) {
      copyFileSync(srcPath, resolve(distDir, dst));
    }
  }
}

const isEntry =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntry) {
  const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  syncWebDistBrand(resolve(clientRoot, "dist"));
}
