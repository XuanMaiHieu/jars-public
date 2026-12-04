import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface Needle {
  /** Human label; the matched value itself is never printed. */
  label: string;
  value: string;
}

export interface Finding {
  file: string;
  label: string;
}

/** Labels of every needle found in `content` (no value is returned). */
export function scanContent(content: string, needles: Needle[]): string[] {
  return needles
    .filter((n) => n.value !== "" && content.includes(n.value))
    .map((n) => n.label);
}

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

/** Scans every file under `dir` (as latin1, so binary assets are covered too). */
export function scanDir(dir: string, needles: Needle[]): Finding[] {
  const out: Finding[] = [];
  for (const file of walk(dir)) {
    const text = readFileSync(file).toString("latin1");
    for (const label of scanContent(text, needles)) out.push({ file, label });
  }
  return out;
}
