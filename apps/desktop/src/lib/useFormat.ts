import { useMemo } from "react";

import { useAppStore } from "../store/app";
import {
  formatBytes,
  formatCount,
  formatDate,
  formatDateTime,
  formatDuration,
  formatPercent,
  formatRelativeTime,
  shortenPath,
} from "./format";

export function useFormat() {
  const language = useAppStore((state) => state.language);
  const units = useAppStore((state) => state.units);
  const home = useAppStore((state) => state.appInfo?.homeDir ?? "");
  const locale = language === "it" ? "it-IT" : "en-US";

  return useMemo(
    () => ({
      locale,
      units,
      bytes: (value: number, options?: { maxFractionDigits?: number }) =>
        formatBytes(value, units, locale, options),
      percent: (value: number, fractionDigits = 1) =>
        formatPercent(value, locale, fractionDigits),
      count: (value: number) => formatCount(value, locale),
      date: (seconds: number | null) => formatDate(seconds, locale),
      dateTime: (seconds: number | null) => formatDateTime(seconds, locale),
      duration: (ms: number) => formatDuration(ms, locale),
      relative: (ms: number) => formatRelativeTime(ms, locale),
      shorten: (path: string) => shortenPath(path, home),
    }),
    [home, locale, units],
  );
}
