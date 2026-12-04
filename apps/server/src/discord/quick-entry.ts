import {
  addDays,
  type Category,
  foldVn,
  nowIso,
  parseAmountToken,
  toVnIso,
} from "@jars/core";

export type DiscordCommandKind =
  | "help"
  | "balance"
  | "month"
  | "budgets"
  | "loans"
  | "check"
  | "summary"
  | "categories";

export type ParsedDiscordInput =
  | { kind: "command"; command: DiscordCommandKind }
  | {
      kind: "entry";
      category: Category;
      amount: number;
      note: string | null;
      occurredAt: string;
    }
  | {
      kind: "ambiguous_category";
      amount: number;
      typeHint: "income" | "expense" | null;
      query: string;
      suggestions: Category[];
    }
  | { kind: "invalid"; reason: string };

const COMMAND_ALIASES: Record<string, DiscordCommandKind> = {
  "?": "help",
  help: "help",
  "tro giup": "help",
  "huong dan": "help",
  "so du": "balance",
  sd: "balance",
  thang: "month",
  tk: "month",
  "ngan sach": "budgets",
  ns: "budgets",
  "muon no": "loans",
  mn: "loans",
  "kiem tra": "check",
  check: "check",
  "tong ket": "summary",
  "hom nay": "summary",
  "danh muc": "categories",
  dm: "categories",
};

const TIME_COLON_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const TIME_H_RE = /^([01]?\d|2[0-3])h([0-5]\d)?$/i;
const DATE_DMY_RE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

function pickAmountFromToken(rawToken: string): {
  amount: number;
  typeHint: "income" | "expense" | null;
} | null {
  let token = rawToken.trim();
  let typeHint: "income" | "expense" | null = null;
  if (token.startsWith("+")) {
    typeHint = "income";
    token = token.slice(1);
  } else if (token.startsWith("-") || token.startsWith("−")) {
    typeHint = "expense";
    token = token.slice(1);
  }
  if (token === "") return null;
  const candidates = parseAmountToken(token);
  if (candidates.length === 0) return null;
  // Với số nguyên < 1000 không hậu tố (vd "35"), ưu tiên hiểu là nghìn đồng ("35.000").
  const amount =
    candidates.length > 1 ? (candidates[1] ?? candidates[0]) : candidates[0];
  return amount !== undefined && amount > 0 ? { amount, typeHint } : null;
}

function wordsOf(s: string): string[] {
  return foldVn(s).split(/\s+/).filter(Boolean);
}

interface CategoryMatch {
  category: Category;
  score: number;
  startIdx: number;
  wordCount: number;
}

function matchCategory(
  textTokens: readonly string[],
  categories: readonly Category[],
  typeHint: "income" | "expense" | null,
): { matched: CategoryMatch | null; suggestions: Category[] } {
  const live = categories.filter((c) => c.deletedAt === null);
  const pool =
    typeHint === null ? live : live.filter((c) => c.type === typeHint);
  const foldedTokens = textTokens.map((t) => foldVn(t));
  if (foldedTokens.length === 0) {
    return { matched: null, suggestions: pool.slice(0, 5) };
  }

  const exactMatches: CategoryMatch[] = [];
  for (const cat of pool) {
    const catWords = wordsOf(cat.name);
    if (catWords.length === 0 || catWords.length > foldedTokens.length) {
      continue;
    }
    for (let i = 0; i <= foldedTokens.length - catWords.length; i++) {
      let ok = true;
      for (let j = 0; j < catWords.length; j++) {
        if (foldedTokens[i + j] !== catWords[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        // Ưu tiên cụm dài hơn, khớp ở đầu câu trước.
        const score = catWords.length * 100 + (i === 0 ? 10 : 0);
        exactMatches.push({
          category: cat,
          score,
          startIdx: i,
          wordCount: catWords.length,
        });
        break;
      }
    }
  }

  if (exactMatches.length > 0) {
    exactMatches.sort((a, b) => b.score - a.score);
    return { matched: exactMatches[0] ?? null, suggestions: [] };
  }

  // Không khớp nguyên cụm: tìm danh mục bắt đầu bằng token đầu tiên nếu duy nhất (≥ 3 ký tự).
  const first = foldedTokens[0] ?? "";
  if (first.length >= 3) {
    const prefixHits = pool.filter((c) => foldVn(c.name).startsWith(first));
    if (prefixHits.length === 1 && prefixHits[0]) {
      return {
        matched: {
          category: prefixHits[0],
          score: 1,
          startIdx: 0,
          wordCount: 1,
        },
        suggestions: [],
      };
    }
  }

  const suggestions = pool
    .filter((c) => {
      const f = foldVn(c.name);
      return foldedTokens.some((t) => t.length >= 2 && f.includes(t));
    })
    .slice(0, 5);

  return {
    matched: null,
    suggestions: suggestions.length > 0 ? suggestions : pool.slice(0, 5),
  };
}

/**
 * Phân tích một dòng tin nhắn Discord (không dùng LLM) thành lệnh hoặc giao dịch 1 dòng.
 * Ví dụ: `ăn sáng 35k phở bò`, `+15tr lương`, `50k cafe hôm qua 14:30`.
 */
export function parseDiscordInput(
  rawText: string,
  categories: readonly Category[],
  referenceIso = nowIso(),
): ParsedDiscordInput {
  const trimmed = rawText.trim();
  if (trimmed === "") {
    return { kind: "invalid", reason: "Tin nhắn trống." };
  }

  const normalizedCmd = foldVn(trimmed).replace(/\s+/g, " ");
  const cmd = COMMAND_ALIASES[normalizedCmd];
  if (cmd !== undefined) {
    return { kind: "command", command: cmd };
  }

  const vnNow = toVnIso(referenceIso);
  let dateStr = vnNow.slice(0, 10);
  let timeStr = vnNow.slice(11, 19);
  const currentYear = Number(dateStr.slice(0, 4));

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  let amount: number | null = null;
  let typeHint: "income" | "expense" | null = null;
  const remaining: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i] ?? "";
    const foldedTok = foldVn(tok);

    // Ngày tương đối: "hôm qua" / "hôm nay"
    if (i + 1 < tokens.length) {
      const two = `${foldedTok} ${foldVn(tokens[i + 1] ?? "")}`;
      if (two === "hom qua") {
        dateStr = addDays(vnNow.slice(0, 10), -1);
        i++;
        continue;
      }
      if (two === "hom nay") {
        dateStr = vnNow.slice(0, 10);
        i++;
        continue;
      }
    }

    // Ngày dd/mm hoặc dd/mm/yyyy
    const dateMatch = DATE_DMY_RE.exec(tok);
    if (dateMatch) {
      const d = Number(dateMatch[1]);
      const m = Number(dateMatch[2]);
      const y = dateMatch[3] ? Number(dateMatch[3]) : currentYear;
      if (isValidCalendarDate(y, m, d)) {
        dateStr = `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
        continue;
      }
    }

    // Giờ HH:mm hoặc HHhMM
    const colonTime = TIME_COLON_RE.exec(tok);
    if (colonTime) {
      timeStr = `${pad2(Number(colonTime[1]))}:${pad2(Number(colonTime[2]))}:00`;
      continue;
    }
    const hTime = TIME_H_RE.exec(tok);
    if (hTime) {
      timeStr = `${pad2(Number(hTime[1]))}:${pad2(Number(hTime[2] ?? "0"))}:00`;
      continue;
    }

    // Số tiền (chỉ nhận token số tiền đầu tiên)
    if (amount === null) {
      const parsedAmt = pickAmountFromToken(tok);
      if (parsedAmt !== null) {
        amount = parsedAmt.amount;
        typeHint = parsedAmt.typeHint;
        continue;
      }
    }

    remaining.push(tok);
  }

  if (amount === null) {
    return {
      kind: "invalid",
      reason:
        "Chưa nhận ra số tiền. Thử nhập dạng: `ăn sáng 35k phở bò` hoặc gõ `?` để xem hướng dẫn.",
    };
  }

  const { matched, suggestions } = matchCategory(
    remaining,
    categories,
    typeHint,
  );
  if (matched === null) {
    return {
      kind: "ambiguous_category",
      amount,
      typeHint,
      query: remaining.join(" "),
      suggestions,
    };
  }

  const noteTokens = remaining.filter(
    (_, idx) =>
      idx < matched.startIdx || idx >= matched.startIdx + matched.wordCount,
  );
  const noteText = noteTokens.join(" ").trim();

  return {
    kind: "entry",
    category: matched.category,
    amount,
    note: noteText === "" ? null : noteText,
    occurredAt: `${dateStr}T${timeStr}+07:00`,
  };
}
