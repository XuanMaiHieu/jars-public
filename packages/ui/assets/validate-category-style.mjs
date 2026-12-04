#!/usr/bin/env node
// Usage: node validate-category-style.mjs <MaterialSymbolsRounded.codepoints> <MaterialIcons.json>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [symPath, miPath] = process.argv.slice(2);
if (!symPath || !miPath) {
  console.error('Usage: validate-category-style.mjs <symbols-codepoints-file> <MaterialIcons.json>');
  process.exit(2);
}
const dir = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(dir, 'category-style.json'), 'utf8'));
const symbols = new Set(
  fs.readFileSync(symPath, 'utf8').split('\n').map((l) => l.trim().split(/\s+/)[0]).filter(Boolean),
);
const materialIcons = new Set(Object.keys(JSON.parse(fs.readFileSync(miPath, 'utf8'))));

const errors = [];
const err = (m) => errors.push(m);
const HEX = /^#[0-9A-Fa-f]{6}$/;
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

if (data.version !== 1) err(`version must be 1, got ${data.version}`);
if (!HEX.test(data.glyphColor ?? '')) err(`glyphColor invalid: ${data.glyphColor}`);
const cats = data.categories ?? [];
if (cats.length !== 50) err(`expected 50 entries, got ${cats.length}`);
const names = new Set();
const iconsByType = { expense: new Set(), income: new Set() };
const counts = { expense: 0, income: 0 };
const ranks = { expense: [], income: [] };
let minContrast = Infinity;
for (const c of cats) {
  const tag = `[${c.name}]`;
  if (names.has(c.name)) err(`${tag} duplicate name`);
  names.add(c.name);
  if (!(c.type in counts)) { err(`${tag} bad type ${c.type}`); continue; }
  counts[c.type]++;
  ranks[c.type].push(c.sortOrder);
  const mi = String(c.icon).replaceAll('_', '-');
  if (!symbols.has(c.icon)) err(`${tag} icon "${c.icon}" not in Material Symbols Rounded`);
  if (!materialIcons.has(mi)) err(`${tag} icon "${mi}" not in @expo/vector-icons MaterialIcons`);
  if (iconsByType[c.type].has(c.icon)) err(`${tag} duplicate icon "${c.icon}" within ${c.type}`);
  iconsByType[c.type].add(c.icon);
  if (!HEX.test(c.color ?? '')) { err(`${tag} bad color ${c.color}`); continue; }
  const ratio = contrast(c.color, data.glyphColor);
  minContrast = Math.min(minContrast, ratio);
  if (ratio < 4.5) err(`${tag} contrast ${ratio.toFixed(2)} < 4.5 (${c.color})`);
}
if (counts.expense !== 43) err(`expected 43 expense, got ${counts.expense}`);
if (counts.income !== 7) err(`expected 7 income, got ${counts.income}`);
for (const t of Object.keys(ranks)) {
  if (!ranks[t].every((v, i) => v === i)) err(`${t} sortOrder must be 0..n-1 in order`);
}

console.log(`entries: ${cats.length} (expense ${counts.expense}, income ${counts.income})`);
console.log(`min contrast: ${minContrast.toFixed(2)}:1`);
if (errors.length) {
  console.error(`FAIL: ${errors.length} problem(s)`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log('OK: all checks passed');
