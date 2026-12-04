const SYMBOL_ALIASES: Readonly<Record<string, string>> = {
  potted_plant: "yard",
  monitoring: "stacked-line-chart",
  stadia_controller: "sports-esports",
};

/**
 * Tên Material Symbols (snake_case, vd `local_gas_station`) →
 * tên glyph của `MaterialIcons` trong @expo/vector-icons (kebab-case, vd `local-gas-station`).
 */
export function toMaterialIconName(symbol: string): string {
  const normalized = symbol.trim();
  return SYMBOL_ALIASES[normalized] ?? normalized.replaceAll("_", "-");
}
