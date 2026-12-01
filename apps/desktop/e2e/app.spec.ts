import { expect, test, type Page } from "@playwright/test";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) {
      errors.push(message.text());
    }
  });
  return errors;
}

const DockerPath =
  "/Users/demo/Library/Containers/com.docker.docker/Data/vms/Docker.raw";

test.describe("Nebyte UI against the mocked IPC layer", () => {
  test("disk overview renders volumes and data-driven categories", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/?mock=1");
    await expect(
      page.getByRole("heading", { name: "Disk overview" }),
    ).toBeVisible();
    await expect(page.getByText("Share of used space")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Macintosh HD/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /SSD Archivio Pro/ }),
    ).toBeVisible();
    await expect(page.getByText("40.7%").first()).toBeVisible();
    await expect(page.getByText("76 GB safe to clean").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("map zooms with the breadcrumb, side list and treemap", async ({
    page,
  }) => {
    await page.goto("/?mock=1");
    await page.getByTestId("nav-map").click();
    await expect(
      page.getByRole("tab", { name: "Radial sunburst" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("canvas").first()).toHaveAttribute(
      "aria-label",
      /Hierarchy chart/,
    );

    await page.getByRole("button", { name: /^Movies ·/ }).click();
    await expect(page.locator('nav[aria-label="Path"]')).toContainText(
      "Movies",
    );
    await expect(page.getByRole("heading", { name: "Movies" })).toBeVisible();

    await page.getByRole("button", { name: "Go up one level" }).first().click();
    await expect(page.getByRole("heading", { name: "demo" })).toBeVisible();

    await page.getByRole("tab", { name: "Block treemap" }).click();
    await expect(
      page.getByRole("tab", { name: "Block treemap" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("canvas").first()).toBeVisible();
  });

  test("largest items filter, select and confirm high-risk moves", async ({
    page,
  }) => {
    await page.goto("/?mock=1");
    await page.getByTestId("nav-largest").click();
    await page.getByPlaceholder("Filter by name or path").fill("Docker");
    await expect(page.getByText("Docker.raw").first()).toBeVisible();

    await page
      .locator('[role="row"]')
      .filter({ hasText: "Docker.raw" })
      .first()
      .click();
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.getByRole("button", { name: "Move to Trash" }).first().click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Docker.raw", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/1 item · 52 GB/)).toBeVisible();
    const confirm = dialog.getByRole("button", { name: "Move anyway" });
    await expect(confirm).toBeDisabled();
    await dialog
      .getByRole("checkbox", {
        name: "I understand what happens to these items",
      })
      .check();
    await confirm.click();

    await expect(
      page.getByRole("dialog").getByText("Moved to the Trash"),
    ).toBeVisible();
    await expect(page.getByRole("dialog").getByText(DockerPath)).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .last()
      .click();
    await expect(page.getByText(/item moved to the Trash/)).toBeVisible();
    await expect(page.getByText("No items match these filters")).toBeVisible();
    await expect(page.getByText("Outdated results")).toBeVisible();
  });

  test("cleanup review starts unselected and moves a whole group", async ({
    page,
  }) => {
    await page.goto("/?mock=1");
    await page.getByRole("button", { name: /Review and free up/ }).click();
    await expect(
      page.getByRole("heading", { name: "Safe cleanup review" }),
    ).toBeVisible();
    await expect(page.getByText("Nothing selected yet")).toBeVisible();

    await page
      .getByRole("checkbox", { name: "Select group Xcode DerivedData" })
      .check();
    await expect(page.getByText(/38.6 GB · 1 item/)).toBeVisible();
    await page
      .getByRole("button", { name: "Review and move to Trash" })
      .click();
    await page.getByRole("button", { name: "Move to Trash" }).last().click();

    await expect(page.getByText(/item moved to the Trash/)).toBeVisible();
    await expect(
      page.getByText("37.4 GB", { exact: false }).first(),
    ).toBeVisible();
    await expect(page.getByText("Xcode DerivedData")).toHaveCount(0);
  });

  test("language and dark theme switch immediately", async ({ page }) => {
    await page.goto("/?mock=1");
    await page.getByTestId("nav-settings").click();
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.locator("select").first().selectOption("it");
    await expect(page.getByTestId("nav-disks")).toContainText("Dischi");
    await expect(page.getByTestId("nav-map")).toContainText("Mappa");
    await expect(page.getByTestId("nav-largest")).toContainText("Classifica");
    await expect(
      page.getByRole("heading", { name: "Impostazioni" }),
    ).toBeVisible();
  });

  test("first launch explains the product before any scan", async ({
    page,
  }) => {
    await page.goto("/?mock=1&mockState=firstRun");
    await expect(
      page.getByRole("heading", { name: "Find out what fills your disk" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Scan my disk" }),
    ).toBeVisible();
    await expect(page.getByText("Works offline")).toBeVisible();
    await expect(page.getByText("Not scanned yet")).toBeVisible();
  });

  test("permission help is shown once when Full Disk Access is missing", async ({
    page,
  }) => {
    await page.goto("/?mock=1&mockFda=0");
    await expect(
      page.getByText("Some folders could not be read"),
    ).toBeVisible();
    await expect(page.getByText("Full Disk Access is off")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Open System Settings" }),
    ).toBeVisible();
  });

  test("the scan menu offers a folder scan", async ({ page }) => {
    await page.goto("/?mock=1");
    await page.getByRole("button", { name: "Scan options" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Scan disk" }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "Scan folder" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("menuitem", { name: "Scan folder" }),
    ).toHaveCount(0);
  });

  test("scanning shows provisional results and can be cancelled", async ({
    page,
  }) => {
    await page.goto("/?mock=1");
    await page.getByTestId("scan-button").click();
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: "Provisional results" })
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).first().click();
    await expect(
      page.getByText("Partial results are shown and labelled incomplete."),
    ).toBeVisible();
  });
});
