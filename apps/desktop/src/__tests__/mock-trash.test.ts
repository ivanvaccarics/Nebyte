import { describe, expect, it } from "vitest";

import { mockInvoke } from "../lib/mock";
import type { ItemPage, Overview, TrashReport } from "../lib/types";

describe("mocked Trash flow", () => {
  it("refuses high-risk items without acknowledgement and reports moved vs freed bytes", async () => {
    const page = await mockInvoke<ItemPage>("get_items", {
      mode: "files",
      limit: 50,
      text: "Docker",
    });
    expect(page.total).toBe(1);
    const id = page.items[0].id;

    await expect(
      mockInvoke<TrashReport>("trash_items", {
        sessionId: "mock-1",
        ids: [id],
        confirmed: true,
        acknowledgeHighRisk: false,
      }),
    ).rejects.toThrow("trash.highRiskNotAcknowledged");

    const report = await mockInvoke<TrashReport>("trash_items", {
      sessionId: "mock-1",
      ids: [id],
      confirmed: true,
      acknowledgeHighRisk: true,
    });
    expect(report.movedCount).toBe(1);
    expect(report.freedBytes).toBe(0);
    expect(report.requiresRescan).toBe(true);

    const after = await mockInvoke<ItemPage>("get_items", {
      mode: "files",
      limit: 50,
      text: "Docker",
    });
    expect(after.total).toBe(0);

    const overview = await mockInvoke<Overview>("get_overview", {});
    expect(overview.stale).toBe("filesMoved");
  });
});
