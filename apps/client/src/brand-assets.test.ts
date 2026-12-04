import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { colors, logoSvg } from "@jars/ui";
import { describe, expect, it } from "vitest";
import { transformDevIndexHtml } from "../scripts/sync-web-dist-brand.mjs";

/** File tĩnh của logo (L-01) phải khớp nguồn chung `@jars/ui/brand`. */
const PUBLIC_DIR = resolve(__dirname, "../public");
const ASSETS_DIR = resolve(__dirname, "../assets");
const read = (name: string) => readFileSync(resolve(PUBLIC_DIR, name));

/** Kích thước ảnh PNG đọc từ khối IHDR (byte 16–23). */
function pngSize(buf: Buffer): { width: number; height: number } {
  expect(buf.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

describe("brand assets", () => {
  it("favicon.svg đúng là logoSvg() — sửa logo thì sinh lại file này", () => {
    expect(read("favicon.svg").toString("utf8").trim()).toBe(logoSvg());
  });

  it("favicon-dev.svg đúng là logoSvg({ ribbon: 'dev' }) (bản dev)", () => {
    expect(read("favicon-dev.svg").toString("utf8").trim()).toBe(
      logoSvg({ ribbon: "dev" }),
    );
  });

  it("bản dev: manifest-dev + PNG có dải DEV đủ file, đúng kích thước", () => {
    const manifest = JSON.parse(
      read("manifest-dev.webmanifest").toString("utf8"),
    ) as { name: string; icons: ManifestIcon[] };
    expect(manifest.name).toBe("Jars DEV");
    for (const icon of manifest.icons) {
      const file = icon.src.replace(/^\//, "");
      expect(file, file).toMatch(/-dev\./);
      expect(existsSync(resolve(PUBLIC_DIR, file)), file).toBe(true);
      if (icon.type === "image/png") {
        const [w, h] = icon.sizes.split("x").map(Number);
        expect(pngSize(read(file)), file).toEqual({ width: w, height: h });
      }
    }
    expect(pngSize(read("apple-touch-icon-dev.png"))).toEqual({
      width: 180,
      height: 180,
    });
    expect(pngSize(read("favicon-32-dev.png"))).toEqual({
      width: 32,
      height: 32,
    });
    expect(pngSize(read("icon-maskable-512-dev.png"))).toEqual({
      width: 512,
      height: 512,
    });
    expect(existsSync(resolve(PUBLIC_DIR, "favicon-dev.ico"))).toBe(true);
    expect(
      manifest.icons.some(
        (i) =>
          i.purpose === "maskable" && i.src === "/icon-maskable-512-dev.png",
      ),
    ).toBe(true);
  });

  it("icon app Expo/Android (icon.png, adaptive-icon.png) đủ file, đúng 1024×1024", () => {
    expect(pngSize(readFileSync(resolve(ASSETS_DIR, "icon.png")))).toEqual({
      width: 1024,
      height: 1024,
    });
    expect(
      pngSize(readFileSync(resolve(ASSETS_DIR, "adaptive-icon.png"))),
    ).toEqual({
      width: 1024,
      height: 1024,
    });
  });

  it("transformDevIndexHtml đổi toàn bộ icon/manifest/title sang bản DEV", () => {
    const prodHtml = read("index.html").toString("utf8");
    const devHtml = transformDevIndexHtml(
      prodHtml.replace("<title>%WEB_TITLE%</title>", "<title>Jars</title>"),
    );
    expect(devHtml).toContain("<title>DEV · Jars</title>");
    expect(devHtml).toContain('href="/favicon-dev.svg"');
    expect(devHtml).toContain('href="/favicon-32-dev.png"');
    expect(devHtml).toContain('href="/favicon-dev.ico"');
    expect(devHtml).toContain('href="/apple-touch-icon-dev.png"');
    expect(devHtml).toContain('href="/manifest-dev.webmanifest"');
    expect(devHtml).toContain('content="Jars DEV"');
  });

  it("manifest khai báo icon có thật, đúng kích thước, có bản maskable", () => {
    const manifest = JSON.parse(
      read("manifest.webmanifest").toString("utf8"),
    ) as {
      name: string;
      icons: ManifestIcon[];
    };
    expect(manifest.name).toBe("Jars");
    for (const icon of manifest.icons) {
      const file = icon.src.replace(/^\//, "");
      expect(existsSync(resolve(PUBLIC_DIR, file)), file).toBe(true);
      if (icon.type === "image/png") {
        const [w, h] = icon.sizes.split("x").map(Number);
        expect(pngSize(read(file)), file).toEqual({ width: w, height: h });
      }
    }
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("apple-touch-icon 180×180, favicon-32 32×32", () => {
    expect(pngSize(read("apple-touch-icon.png"))).toEqual({
      width: 180,
      height: 180,
    });
    expect(pngSize(read("favicon-32.png"))).toEqual({ width: 32, height: 32 });
  });

  it("index.html khai báo favicon, apple-touch-icon và manifest", () => {
    const html = read("index.html").toString("utf8");
    for (const href of [
      "/favicon.svg",
      "/favicon.ico",
      "/apple-touch-icon.png",
      "/manifest.webmanifest",
    ])
      expect(html).toContain(`href="${href}"`);
  });

  it("màu nền/theme của manifest = token nền dark của app (giao diện mặc định)", () => {
    const manifest = JSON.parse(
      read("manifest.webmanifest").toString("utf8"),
    ) as {
      background_color: string;
      theme_color: string;
    };
    expect(manifest.background_color).toBe(colors.dark.bg);
    expect(manifest.theme_color).toBe(colors.dark.bg);
  });
});
