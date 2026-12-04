/** Phím tắt mở màn Tìm kiếm trên web desktop (PRD-03 §2): `/` hoặc Ctrl/⌘+K. */

export interface ShortcutEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean | undefined;
  defaultPrevented?: boolean | undefined;
}

export interface ShortcutTargetLike {
  tagName?: string | undefined;
  isContentEditable?: boolean | undefined;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** Đang gõ trong ô nhập (input, textarea, select, contenteditable). */
export function isTypingTarget(target: ShortcutTargetLike | null): boolean {
  if (!target) return false;
  if (target.isContentEditable === true) return true;
  return (
    target.tagName !== undefined &&
    TYPING_TAGS.has(target.tagName.toUpperCase())
  );
}

export function isSearchShortcut(
  e: ShortcutEventLike,
  target: ShortcutTargetLike | null,
): boolean {
  if (e.defaultPrevented === true || e.isComposing === true) return false;
  if (isTypingTarget(target)) return false;
  if (e.altKey) return false;
  const key = e.key.toLowerCase();
  if (key === "k") return (e.ctrlKey || e.metaKey) && !e.shiftKey;
  if (e.key === "/") return !e.ctrlKey && !e.metaKey;
  return false;
}
