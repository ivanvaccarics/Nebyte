import { api } from "./ipc";
import type {
  AppInfo,
  Category,
  ChartResponse,
  CleanupReview,
  ErrorList,
  ItemPage,
  OperationLogEntry,
  Overview,
  SelectedItem,
  SessionSnapshot,
  Settings,
  TrashReport,
  Volume,
} from "./types";

export interface StartScanArgs {
  volumeId?: string;
  path?: string;
}

export interface ChartArgs {
  sessionId: string;
  root?: number;
  depth?: number;
  budget?: number;
  expandPackages?: boolean;
}

export interface ItemsArgs {
  sessionId: string;
  mode: "files" | "folders";
  root?: number;
  offset?: number;
  limit?: number;
  sortKey?: "size" | "name" | "category" | "modified";
  sortDir?: "asc" | "desc";
  categories?: Category[];
  minSize?: number;
  text?: string;
  expandPackages?: boolean;
}

export const commands = {
  appInfo: () => api<AppInfo>("get_app_info"),
  listVolumes: () => api<Volume[]>("list_volumes"),
  listSessions: () => api<SessionSnapshot[]>("list_sessions"),
  getSession: (sessionId: string) =>
    api<SessionSnapshot>("get_session", { sessionId }),
  startScan: (args: StartScanArgs) => api<SessionSnapshot>("start_scan", args),
  cancelScan: (sessionId: string) => api<void>("cancel_scan", { sessionId }),
  overview: (sessionId: string) => api<Overview>("get_overview", { sessionId }),
  chart: (args: ChartArgs) =>
    api<ChartResponse>("get_chart", {
      sessionId: args.sessionId,
      root: args.root,
      depth: args.depth,
      budget: args.budget,
      expandPackages: args.expandPackages,
    }),
  items: (args: ItemsArgs) =>
    api<ItemPage>("get_items", {
      sessionId: args.sessionId,
      mode: args.mode,
      root: args.root,
      offset: args.offset,
      limit: args.limit,
      sortKey: args.sortKey,
      sortDir: args.sortDir,
      categories: args.categories,
      minSize: args.minSize,
      text: args.text,
      expandPackages: args.expandPackages,
    }),
  selectedItems: (sessionId: string, ids: number[]) =>
    api<SelectedItem[]>("get_selected_items", { sessionId, ids }),
  cleanupReview: (sessionId: string) =>
    api<CleanupReview>("get_cleanup_review", { sessionId }),
  errors: (sessionId: string, offset = 0, limit = 200) =>
    api<ErrorList>("get_scan_errors", { sessionId, offset, limit }),
  revealItem: (sessionId: string, nodeId: number) =>
    api<string>("reveal_item", { sessionId, nodeId }),
  copyItemPath: (sessionId: string, nodeId: number) =>
    api<string>("copy_item_path", { sessionId, nodeId }),
  trashItems: (
    sessionId: string,
    ids: number[],
    confirmed: boolean,
    acknowledgeHighRisk: boolean,
  ) =>
    api<TrashReport>("trash_items", {
      sessionId,
      ids,
      confirmed,
      acknowledgeHighRisk,
    }),
  settings: () => api<Settings>("get_settings"),
  setSettings: (settings: Settings) =>
    api<Settings>("set_settings", { settings }),
  operationLog: (limit = 200) =>
    api<OperationLogEntry[]>("read_operation_log", { limit }),
  clearOperationLog: () => api<void>("clear_operation_log"),
  clearLocalData: () => api<void>("clear_local_data"),
  openPrivacySettings: () => api<void>("open_privacy_settings"),
};
