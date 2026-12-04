import {
  DEFAULT_FONT_ID,
  FONT_WEIGHTS,
  type FontWeight,
  fontFamilyName,
  isFontId,
  normalizeFontId,
} from "@jars/ui";
import * as Font from "expo-font";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { STORAGE_KEYS, storage } from "../lib/storage";
import { fontSources } from "./font-sources";

interface FontContextValue {
  /** Font đang hiển thị (đã nạp xong). */
  fontId: string;
  /** Tên font-family cho một độ đậm của font đang chọn. */
  familyFor: (weight: FontWeight) => string;
  /** Chọn font mới: nạp 400/600/700 của nó rồi mới đổi + lưu. */
  setFontId: (id: string) => Promise<void>;
  /** Nạp riêng bản 600 để xem trước trong danh sách chọn font. */
  loadPreview: (id: string) => Promise<void>;
  /** Font `id` (độ đậm `weight`) đã nạp, dùng được chưa. */
  isLoaded: (id: string, weight: FontWeight) => boolean;
  /** Đang nạp font đã chọn khi khởi động. */
  ready: boolean;
}

const FontContext = createContext<FontContextValue | null>(null);

// Mỗi (font, độ đậm) chỉ nạp một lần cho cả phiên.
const loading = new Map<string, Promise<void>>();

function loadWeight(id: string, weight: FontWeight): Promise<void> {
  const family = fontFamilyName(id, weight);
  const existing = loading.get(family);
  if (existing) return existing;
  const source = fontSources[id]?.[weight];
  if (source === undefined)
    return Promise.reject(new Error(`Không có file font ${family}`));
  const p = Font.loadAsync({ [family]: source }).catch((err: unknown) => {
    loading.delete(family); // cho phép thử lại
    throw err;
  });
  loading.set(family, p);
  return p;
}

export function FontProvider({ children }: { children: ReactNode }) {
  const [fontId, setFontIdState] = useState(DEFAULT_FONT_ID);
  const [ready, setReady] = useState(false);
  const [loadedKeys, setLoadedKeys] = useState<ReadonlySet<string>>(new Set());
  const loadedRef = useRef(new Set<string>());

  const markLoaded = useCallback(
    (id: string, weights: readonly FontWeight[]) => {
      for (const w of weights) loadedRef.current.add(fontFamilyName(id, w));
      setLoadedKeys(new Set(loadedRef.current));
    },
    [],
  );

  const loadFull = useCallback(
    async (id: string) => {
      await Promise.all(FONT_WEIGHTS.map((w) => loadWeight(id, w)));
      markLoaded(id, FONT_WEIGHTS);
    },
    [markLoaded],
  );

  // Khởi động: đọc font đã lưu, chỉ nạp font đó (hỏng → quay về mặc định).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = normalizeFontId(await storage.getItem(STORAGE_KEYS.font));
      try {
        await loadFull(saved);
        if (!cancelled) setFontIdState(saved);
      } catch {
        try {
          await loadFull(DEFAULT_FONT_ID);
        } catch {
          // dùng font hệ thống
        }
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFull]);

  const setFontId = useCallback(
    async (id: string) => {
      if (!isFontId(id)) return;
      await loadFull(id);
      setFontIdState(id);
      void storage.setItem(STORAGE_KEYS.font, id);
    },
    [loadFull],
  );

  const loadPreview = useCallback(
    async (id: string) => {
      if (!isFontId(id)) return;
      try {
        await loadWeight(id, 600);
        markLoaded(id, [600]);
      } catch {
        // xem trước thất bại: hàng đó giữ font hiện tại
      }
    },
    [markLoaded],
  );

  const value = useMemo<FontContextValue>(
    () => ({
      fontId,
      familyFor: (weight) => fontFamilyName(fontId, weight),
      setFontId,
      loadPreview,
      isLoaded: (id, weight) => loadedKeys.has(fontFamilyName(id, weight)),
      ready,
    }),
    [fontId, loadedKeys, ready, setFontId, loadPreview],
  );

  return <FontContext.Provider value={value}>{children}</FontContext.Provider>;
}

export function useFont(): FontContextValue {
  const ctx = useContext(FontContext);
  if (!ctx) throw new Error("useFont phải nằm trong <FontProvider>");
  return ctx;
}
