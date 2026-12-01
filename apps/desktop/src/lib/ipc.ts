import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { mockInvoke, mockListen } from "./mock";

export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/// Playwright and `npm run dev` in a browser exercise the UI against the mocked
/// IPC layer; the real app always goes through Tauri.
export const useMock =
  !isTauri ||
  (typeof location !== "undefined" &&
    new URLSearchParams(location.search).has("mock"));

export async function api<T>(command: string, args?: object): Promise<T> {
  if (useMock) {
    return mockInvoke<T>(command, (args ?? {}) as Record<string, unknown>);
  }
  return tauriInvoke<T>(command, args as Record<string, unknown>);
}

export function onEvent<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<() => void> {
  if (useMock) {
    return mockListen<T>(event, handler);
  }
  return listen<T>(event, (message) => handler(message.payload));
}

export interface DragDropHandlers {
  onOver?: () => void;
  onLeave?: () => void;
  onDrop: (path: string) => void;
}

export async function onFolderDrop(
  handlers: DragDropHandlers,
): Promise<() => void> {
  if (useMock) {
    return () => undefined;
  }
  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === "over") handlers.onOver?.();
    else if (event.payload.type === "leave") handlers.onLeave?.();
    else if (event.payload.type === "drop" && event.payload.paths.length > 0) {
      handlers.onDrop(event.payload.paths[0]);
    }
  });
  return unlisten;
}

export async function pickFolder(title: string): Promise<string | null> {
  if (useMock) {
    return "/Users/demo/Documents";
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const result = await open({
    directory: true,
    multiple: false,
    title,
  });
  return typeof result === "string" ? result : null;
}

export async function copyText(text: string): Promise<void> {
  if (useMock) {
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Clipboard is unavailable in some browsers; the mock can ignore it.
    }
    return;
  }
  const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
  await writeText(text);
}
