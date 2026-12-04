import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import type { MiddlewareHandler } from "hono";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
};

const IMMUTABLE = "public, max-age=31536000, immutable";
const NO_CACHE = "no-cache";

const MISSING_DIST =
  "Chưa có bản build web (apps/client/dist). Chạy `pnpm build:web` rồi tải lại trang.\n";

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Expo emits content-hashed files under `_expo/static` (and `assets` for media). */
function cacheControlFor(urlPath: string): string {
  if (/^\/(?:_expo\/static|assets)\//.test(urlPath)) return IMMUTABLE;
  return NO_CACHE;
}

/**
 * Serves the Expo web export. Non-`/api` GET/HEAD requests that match no file fall
 * back to `index.html` (Expo `single` output = SPA); a missing file that looks like
 * an asset (has an extension) is a plain 404 instead.
 */
export function staticSite(distDir: string): MiddlewareHandler {
  const root = normalize(distDir);

  const respond = async (
    file: string,
    urlPath: string,
    method: string,
  ): Promise<Response> => {
    const body = await readFile(file);
    const headers = {
      "Content-Type":
        TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": cacheControlFor(urlPath),
    };
    return new Response(method === "HEAD" ? null : body, { headers });
  };

  return async (c) => {
    const method = c.req.method;
    if (method !== "GET" && method !== "HEAD") {
      return c.text("Method Not Allowed", 405);
    }
    const indexFile = join(root, "index.html");
    if (!(await isFile(indexFile))) {
      return c.text(MISSING_DIST, 503);
    }

    let urlPath: string;
    try {
      urlPath = decodeURIComponent(c.req.path);
    } catch {
      return c.text("Bad Request", 400);
    }
    if (urlPath.includes("\0")) return c.text("Bad Request", 400);

    const candidate = normalize(join(root, urlPath));
    const inside = candidate.startsWith(root + sep);
    if (inside && (await isFile(candidate))) {
      return respond(candidate, urlPath, method);
    }
    if (extname(urlPath) !== "") return c.text("Not Found", 404);
    return respond(indexFile, "/index.html", method);
  };
}
