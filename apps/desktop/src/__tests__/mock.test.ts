import { describe, expect, it } from "vitest";

import { mockInvoke } from "../lib/mock";
import type {
  ChartResponse,
  CleanupReview,
  ItemPage,
  Overview,
} from "../lib/types";

describe("mocked IPC data", () => {
  it("reports categories that add up to the scanned total", async () => {
    const overview = await mockInvoke<Overview>("get_overview", {});
    const total = overview.categories.reduce(
      (sum, category) => sum + category.allocated,
      0,
    );
    expect(total).toBe(overview.scannedAllocated);
    const shares = overview.categories.reduce(
      (sum, category) => sum + category.shareOfUsed,
      0,
    );
    expect(shares).toBeCloseTo(100, 0);
  });

  it("keeps chart children consistent with their parent", async () => {
    const chart = await mockInvoke<ChartResponse>("get_chart", {
      root: 0,
      depth: 6,
      budget: 4000,
    });
    const children = chart.node.children.reduce(
      (sum, child) => sum + child.allocated,
      0,
    );
    expect(children).toBeLessThanOrEqual(chart.node.allocated);
    expect(chart.node.allocated - children).toBeLessThan(
      chart.node.allocated * 0.01,
    );
    expect(chart.budgetUsed).toBeLessThanOrEqual(4000);
  });

  it("pages and filters the largest items", async () => {
    const page = await mockInvoke<ItemPage>("get_items", {
      mode: "files",
      limit: 50,
    });
    expect(page.total).toBeGreaterThan(0);
    expect(page.items[0].name).toBe("Docker.raw");
    const sizes = page.items.map((item) => item.allocated);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    expect(page.facets.reduce((sum, facet) => sum + facet.count, 0)).toBe(
      page.total,
    );
  });

  it("filters by text and category", async () => {
    const page = await mockInvoke<ItemPage>("get_items", {
      mode: "files",
      limit: 50,
      text: "thesis",
    });
    expect(page.total).toBe(1);
    expect(page.items[0].name).toBe("thesis.pdf");

    const videos = await mockInvoke<ItemPage>("get_items", {
      mode: "files",
      limit: 50,
      categories: ["video"],
    });
    expect(videos.items.every((item) => item.category === "video")).toBe(true);
    const videoFacet = videos.facets.find(
      (facet) => facet.category === "video",
    );
    expect(videoFacet?.count).toBe(videos.total);
  });

  it("lists cleanup rules with a safe subtotal", async () => {
    const review = await mockInvoke<CleanupReview>("get_cleanup_review", {});
    expect(review.groups.length).toBeGreaterThan(0);
    const safe = review.groups
      .filter((group) => group.rule.risk === "low")
      .reduce((sum, group) => sum + group.bytes, 0);
    expect(review.safeBytes).toBe(safe);
    expect(review.potentialBytes).toBeGreaterThanOrEqual(review.safeBytes);
    expect(review.groups.some((group) => group.rule.risk === "high")).toBe(
      true,
    );
  });
});
