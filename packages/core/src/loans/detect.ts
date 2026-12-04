/**
 * Detects expenses that look like a loan from their note (PRD-05 §4). Pure.
 *
 * Matches "mượn" / "cho vay" ignoring case and diacritics, but NOT other
 * words that fold to the same letters ("muộn", "muốn"): an occurrence of
 * folded "muon" counts only when the original text is "mượn" or the plain
 * ASCII "muon" (typed without diacritics).
 */
import { normalizeCategoryName } from "../domain/category-name";
import { foldVn } from "../search/text";
import { toVnIso } from "../time";

export interface LoanNoteInfo {
  person: string | null;
  dueDate: string | null;
}

const MAX_PERSON = 60;

function findMuon(note: string): { index: number; length: number } | null {
  const text = note.normalize("NFC");
  const folded = foldVn(text);
  let from = 0;
  for (;;) {
    const i = folded.indexOf("muon", from);
    if (i < 0) return null;
    const original = text.slice(i, i + 4).toLowerCase();
    if (original === "mượn" || original === "muon") {
      return { index: i, length: 4 };
    }
    from = i + 1;
  }
}

function findChoVay(note: string): { index: number; length: number } | null {
  const text = note.normalize("NFC");
  const i = foldVn(text).indexOf("cho vay");
  return i < 0 ? null : { index: i, length: "cho vay".length };
}

export function looksLikeLoanNote(note: string | null): boolean {
  return (
    note !== null && (findMuon(note) !== null || findChoVay(note) !== null)
  );
}

function cleanPerson(raw: string): string | null {
  // last clause only, without leading "cho" and edge punctuation
  const clause = raw.split(/[,;.\n]/).pop() ?? "";
  const stripped = clause
    .replace(/^[\s\-–:]+|[\s\-–:]+$/g, "")
    .replace(/^cho\s+/i, "")
    .trim();
  if (stripped === "" || /^cho$/i.test(stripped)) return null;
  return normalizeCategoryName(stripped).slice(0, MAX_PERSON).trim() || null;
}

function firstClause(raw: string): string {
  const cut = raw.split(/[,;.\n]/)[0] ?? "";
  const folded = foldVn(cut);
  const hen = folded.indexOf("hen ");
  return hen >= 0 ? cut.slice(0, hen) : cut;
}

function parsePerson(note: string): string | null {
  const text = note.normalize("NFC");
  const muon = findMuon(text);
  if (muon !== null) {
    const before = cleanPerson(text.slice(0, muon.index));
    if (before !== null) return before;
    // "Cho mượn Nam", "Mượn: Nam": the name follows
    return cleanPerson(firstClause(text.slice(muon.index + muon.length)));
  }
  const vay = findChoVay(text);
  if (vay !== null) {
    const after = cleanPerson(firstClause(text.slice(vay.index + vay.length)));
    if (after !== null) return after;
    return cleanPerson(text.slice(0, vay.index));
  }
  return null;
}

function validDate(y: number, m: number, d: number): string | null {
  const iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso
    ? null
    : iso;
}

/**
 * "hẹn trả dd/mm[/yyyy]": year defaults to the transaction's year, and to
 * the next year when that would fall before the transaction date.
 */
function parseDueDate(note: string, occurredAt: string): string | null {
  const folded = foldVn(note);
  const m = /hen tra\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?!\d)/.exec(
    folded,
  );
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const txDate = toVnIso(occurredAt).slice(0, 10);
  const txYear = Number(txDate.slice(0, 4));
  if (m[3] !== undefined) {
    const y = Number(m[3]);
    return validDate(m[3].length === 2 ? 2000 + y : y, month, day);
  }
  const same = validDate(txYear, month, day);
  if (same !== null && same >= txDate) return same;
  return validDate(txYear + 1, month, day);
}

export function parseLoanNote(note: string, occurredAt: string): LoanNoteInfo {
  return {
    person: parsePerson(note),
    dueDate: parseDueDate(note, occurredAt),
  };
}
