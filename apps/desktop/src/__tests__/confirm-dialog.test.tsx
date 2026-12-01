import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "../components/ConfirmDialog";
import type { SelectedItem } from "../lib/types";
import { useAppStore } from "../store/app";

useAppStore.setState({
  appInfo: {
    computerName: "MacBook Pro",
    platform: "macos",
    fullDiskAccess: true,
    homeDir: "/Users/demo",
    appVersion: "0.1.0",
    revealLabelKey: "action.revealFinder",
    trashAvailable: true,
    appPath: null,
    volumeCount: 1,
  },
  language: "en",
  units: "decimal",
});

const riskyItem: SelectedItem = {
  id: 7,
  row: {
    id: 7,
    name: "Docker.raw",
    path: "/Users/demo/Library/Containers/com.docker.docker/Data/vms/Docker.raw",
    kind: "file",
    category: "apps",
    modified: 1_700_000_000,
    allocated: 52_000_000_000,
    logical: 53_000_000_000,
    fileCount: 1,
    hardLink: false,
    sparse: true,
    cloudPlaceholder: false,
    packageRoot: false,
    reclaimable: false,
  },
  protection: null,
  risk: "high",
  warningKeys: ["warning.dockerDisk"],
};

const safeItem: SelectedItem = {
  ...riskyItem,
  id: 8,
  row: {
    ...riskyItem.row,
    id: 8,
    name: "DerivedData",
    path: "/Users/demo/Library/Developer/Xcode/DerivedData",
  },
  risk: "low",
  warningKeys: [],
};

describe("ConfirmDialog", () => {
  it("lists every path and requires acknowledgement for high-risk items", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        items={[riskyItem]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText("Docker.raw")).toBeInTheDocument();
    expect(
      screen.getByText(
        "/Users/demo/Library/Containers/com.docker.docker/Data/vms/Docker.raw",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 item · 52 GB/)).toBeInTheDocument();

    const confirm = screen.getByRole("button", { name: "Move anyway" });
    expect(confirm).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "I understand what happens to these items",
      }),
    );
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith(true);
  });

  it("can confirm low-risk items without an extra acknowledgement", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        items={[safeItem]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );
    const confirm = screen.getByRole("button", { name: "Move to Trash" });
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith(false);
  });
});
