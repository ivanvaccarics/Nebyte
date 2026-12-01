import type { Theme } from "../store/app";

/// One stable mapping from top-level branch to colour (MAP-09). The legend
/// always states that colour means branch, never category.
const LIGHT = [
  "#0f766e",
  "#e11d48",
  "#4f46e5",
  "#d97706",
  "#7c3aed",
  "#059669",
  "#db2777",
  "#64748b",
  "#0ea5e9",
  "#94a3b8",
];

const DARK = [
  "#2dd4bf",
  "#fb7185",
  "#8b9cf7",
  "#f5b451",
  "#a78bfa",
  "#6ee7b7",
  "#f9a8d4",
  "#94a3b8",
  "#38bdf8",
  "#cbd5e1",
];

export function branchPalette(theme: Theme): string[] {
  return theme === "dark" ? DARK : LIGHT;
}

export function branchColor(branch: number, theme: Theme): string {
  const palette = branchPalette(theme);
  const index = Math.abs(branch) % palette.length;
  return palette[index];
}
