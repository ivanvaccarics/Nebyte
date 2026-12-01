import type { Theme } from "../store/app";

/// One stable mapping from top-level branch to colour (MAP-09). The legend
/// always states that colour means branch, never category.
const LIGHT = [
  "#0d7377",
  "#d0603f",
  "#5b6b9a",
  "#8a6d3b",
  "#6a5aa8",
  "#4e7a5e",
  "#a05a7a",
  "#3d8b8f",
  "#8a5a44",
  "#6e7979",
];

const DARK = [
  "#38b2b7",
  "#f08c74",
  "#8da0d8",
  "#d7ab79",
  "#a294e0",
  "#7fc59a",
  "#e39ab8",
  "#65b8bc",
  "#c99a84",
  "#a9b2b2",
];

export function branchPalette(theme: Theme): string[] {
  return theme === "dark" ? DARK : LIGHT;
}

export function branchColor(branch: number, theme: Theme): string {
  const palette = branchPalette(theme);
  const index = Math.abs(branch) % palette.length;
  return palette[index];
}
