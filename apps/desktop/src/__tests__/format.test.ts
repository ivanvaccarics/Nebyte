import { describe, expect, it } from "vitest";

import {
  formatBytes,
  formatPercent,
  readableInk,
  shortenPath,
} from "../lib/format";

describe("byte formatting", () => {
  it("uses decimal units by default", () => {
    expect(formatBytes(1_000_000_000, "decimal", "en-US")).toBe("1 GB");
    expect(formatBytes(742_800_000_000, "decimal", "en-US")).toBe("742.8 GB");
    expect(formatBytes(742_800_000_000, "decimal", "it-IT")).toBe("742,8 GB");
  });

  it("uses binary units when asked", () => {
    expect(formatBytes(1_073_741_824, "binary", "en-US")).toBe("1 GiB");
  });

  it("keeps small values in bytes", () => {
    expect(formatBytes(512, "decimal", "en-US")).toBe("512 B");
    expect(formatBytes(0, "binary", "en-US")).toBe("0 B");
  });

  it("formats percentages by locale", () => {
    expect(formatPercent(74.25, "en-US")).toBe("74.3%");
    expect(formatPercent(74.25, "it-IT")).toBe("74,3%");
    expect(formatPercent(Number.NaN, "en-US")).toBe("—");
  });
});

describe("contrast helper", () => {
  it("picks dark ink on the light system teal", () => {
    // White small text on #499DA1 is about 3.2:1, so the chart labels must not
    // use white there (DS-07).
    expect(readableInk("#499DA1")).toBe("#0B1616");
  });

  it("keeps white ink on dark tokens", () => {
    expect(readableInk("#0D7377")).toBe("#FFFFFF");
    expect(readableInk("#8A5A44")).toBe("#FFFFFF");
  });
});

describe("path shortening", () => {
  it("replaces only the home prefix", () => {
    expect(shortenPath("/Users/demo/Movies/a.mov", "/Users/demo")).toBe(
      "~/Movies/a.mov",
    );
    expect(shortenPath("/Volumes/Archive/a.mov", "/Users/demo")).toBe(
      "/Volumes/Archive/a.mov",
    );
    expect(shortenPath("/Users/demo", "/Users/demo")).toBe("~");
  });
});
