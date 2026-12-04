import { useEffect } from "react";
import { Platform } from "react-native";
import { devTitle, IS_DEV_BUILD } from "./app-env";

export const DEV_FAVICON = "/favicon-dev.svg";
export const DEV_FAVICON_PNG = "/favicon-32-dev.png";
export const DEV_FAVICON_ICO = "/favicon-dev.ico";
/** iOS dùng ảnh này cho bảng Chia sẻ và "Thêm vào MH chính" (không dùng favicon SVG). */
export const DEV_APPLE_TOUCH_ICON = "/apple-touch-icon-dev.png";
export const DEV_MANIFEST = "/manifest-dev.webmanifest";

function addLink(head: HTMLHeadElement, attrs: Record<string, string>): void {
  const link = document.createElement("link");
  for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v);
  head.appendChild(link);
}

/**
 * Web bản dev: favicon, apple-touch-icon (iOS Chia sẻ / MH chính) và manifest đều là bản có
 * dải "DEV"; tiêu đề tab "DEV · …".
 * Tiêu đề do expo-router đổi theo từng màn, nên theo dõi thẻ <title> để gắn lại tiền tố.
 */
export function useDevWebBranding(): void {
  useEffect(() => {
    if (
      !IS_DEV_BUILD ||
      Platform.OS !== "web" ||
      typeof document === "undefined"
    ) {
      return;
    }
    const head = document.head;
    for (const link of Array.from(
      head.querySelectorAll(
        "link[rel~='icon'], link[rel='apple-touch-icon'], link[rel='manifest']",
      ),
    )) {
      link.remove();
    }
    addLink(head, { rel: "icon", type: "image/svg+xml", href: DEV_FAVICON });
    addLink(head, {
      rel: "icon",
      type: "image/png",
      sizes: "32x32",
      href: DEV_FAVICON_PNG,
    });
    addLink(head, {
      rel: "icon",
      sizes: "16x16 32x32 48x48",
      href: DEV_FAVICON_ICO,
    });
    addLink(head, { rel: "apple-touch-icon", href: DEV_APPLE_TOUCH_ICON });
    addLink(head, { rel: "manifest", href: DEV_MANIFEST });

    const appTitleMeta = head.querySelector(
      "meta[name='apple-mobile-web-app-title']",
    );
    if (appTitleMeta) appTitleMeta.setAttribute("content", "Jars DEV");

    const apply = () => {
      const next = devTitle(document.title);
      if (document.title !== next) document.title = next;
    };
    apply();
    const titleEl = head.querySelector("title");
    if (!titleEl) return;
    const observer = new MutationObserver(apply);
    observer.observe(titleEl, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);
}
