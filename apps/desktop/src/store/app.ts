import { create } from "zustand";

import i18n, { detectLanguage, type Language } from "../i18n";
import { commands } from "../lib/commands";
import { resolveUnits } from "../lib/format";
import type {
  AppInfo,
  Category,
  Overview,
  ScanFinishedEvent,
  ScanProgress,
  ScanProgressEvent,
  SessionSnapshot,
  Settings,
  Volume,
} from "../lib/types";

export type View = "disks" | "map" | "largest" | "cleanup" | "settings";
export type Theme = "light" | "dark";
export type MapMode = "sunburst" | "treemap";

export interface Toast {
  id: number;
  kind: "success" | "error" | "info" | "warning";
  message: string;
}

let toastId = 1;

function systemTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveTheme(setting: Settings["theme"]): Theme {
  return setting === "light" || setting === "dark" ? setting : systemTheme();
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
}

function applyLanguage(language: Language): void {
  document.documentElement.lang = language;
  void i18n.changeLanguage(language);
}

export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const candidates = [raw, raw.split(":")[0]];
  for (const candidate of candidates) {
    if (candidate && i18n.exists(candidate)) {
      return String(i18n.t(candidate));
    }
  }
  return raw;
}

export interface AppStore {
  ready: boolean;
  bootError: string | null;
  view: View;
  appInfo: AppInfo | null;
  settings: Settings;
  language: Language;
  theme: Theme;
  units: "decimal" | "binary";
  volumes: Volume[];
  sessions: SessionSnapshot[];
  selectedVolumeId: string | null;
  activeSessionId: string | null;
  session: SessionSnapshot | null;
  overview: Overview | null;
  overviews: Record<string, Overview>;
  scanning: boolean;
  progress: ScanProgress | null;
  toasts: Toast[];
  mapTrail: { id: number; label: string }[];
  mapMode: MapMode;
  largestRoot: number;
  largestRootLabel: string;
  largestMode: "files" | "folders";
  largestCategory: Category | null;
  largestMinSize: number;
  largestText: string;
  largestLimit: number;

  bootstrap: () => Promise<void>;
  navigate: (view: View) => void;
  refreshVolumes: () => Promise<void>;
  selectVolume: (volumeId: string) => Promise<void>;
  scan: (volumeId?: string, path?: string) => Promise<void>;
  cancelScan: () => Promise<void>;
  rescan: () => Promise<void>;
  openSession: (sessionId: string) => Promise<void>;
  refreshOverview: () => Promise<void>;
  handleProgress: (event: ScanProgressEvent) => void;
  handleFinished: (event: ScanFinishedEvent) => void;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  addToast: (kind: Toast["kind"], message: string) => void;
  dismissToast: (id: number) => void;
  openMapNode: (id: number, label: string) => void;
  mapUpTo: (index: number) => void;
  setMapMode: (mode: MapMode) => void;
  setLargest: (
    patch: Partial<
      Pick<
        AppStore,
        | "largestRoot"
        | "largestRootLabel"
        | "largestMode"
        | "largestCategory"
        | "largestMinSize"
        | "largestText"
        | "largestLimit"
      >
    >,
  ) => void;
}

const DEFAULT_SETTINGS: Settings = {
  language: "system",
  theme: "system",
  units: "auto",
  exclusions: [],
  redactPaths: false,
};

export const useAppStore = create<AppStore>((set, get) => ({
  ready: false,
  bootError: null,
  view: "disks",
  appInfo: null,
  settings: DEFAULT_SETTINGS,
  language: "en",
  theme: "light",
  units: "decimal",
  volumes: [],
  sessions: [],
  selectedVolumeId: null,
  activeSessionId: null,
  session: null,
  overview: null,
  overviews: {},
  scanning: false,
  progress: null,
  toasts: [],
  mapTrail: [],
  mapMode: "sunburst",
  largestRoot: 0,
  largestRootLabel: "",
  largestMode: "files",
  largestCategory: null,
  largestMinSize: 0,
  largestText: "",
  largestLimit: 50,

  bootstrap: async () => {
    try {
      const [appInfo, settings, volumes, sessions] = await Promise.all([
        commands.appInfo(),
        commands.settings(),
        commands.listVolumes(),
        commands.listSessions(),
      ]);
      const language = detectLanguage(settings.language);
      applyTheme(resolveTheme(settings.theme));
      applyLanguage(language);
      const latest =
        sessions.find((entry) => entry.hasResult) ?? sessions[0] ?? null;
      const completed = sessions.filter((entry) => entry.hasResult).slice(0, 6);
      const overviews: Record<string, Overview> = {};
      await Promise.all(
        completed.map(async (entry) => {
          try {
            overviews[entry.id] = await commands.overview(entry.id);
          } catch {
            // A session can disappear between listing and loading.
          }
        }),
      );
      set({
        ready: true,
        bootError: null,
        appInfo,
        settings,
        language,
        theme: resolveTheme(settings.theme),
        units: resolveUnits(settings, appInfo.platform),
        volumes,
        sessions,
        selectedVolumeId: latest?.volume?.id ?? volumes[0]?.id ?? null,
        activeSessionId: latest?.id ?? null,
        session: latest,
        mapTrail: latest ? [{ id: 0, label: latest.rootName }] : [],
        overview: latest ? (overviews[latest.id] ?? null) : null,
        overviews,
        scanning: latest?.status === "running",
        progress: latest?.progress ?? null,
      });
    } catch (error) {
      set({ ready: true, bootError: errorMessage(error) });
    }
  },

  navigate: (view) => set({ view }),

  refreshVolumes: async () => {
    try {
      const volumes = await commands.listVolumes();
      const current = get().volumes;
      if (JSON.stringify(volumes) !== JSON.stringify(current)) {
        set({ volumes });
      }
      const session = get().session;
      if (session?.status === "completed") {
        const overview = get().overview;
        if (overview) {
          const live = volumes.find(
            (volume) => volume.id === overview.volume?.id,
          );
          if (!live && overview.volumeConnected) {
            set({
              overview: {
                ...overview,
                volumeConnected: false,
                stale: "volumeDisconnected",
              },
            });
          } else if (live && !overview.volumeConnected) {
            set({ overview: { ...overview, volumeConnected: true } });
          }
        }
      }
    } catch {
      // A transient volume error must not break the UI.
    }
  },

  selectVolume: async (volumeId) => {
    set({ selectedVolumeId: volumeId });
    const session = get()
      .sessions.filter(
        (entry) => entry.volume?.id === volumeId && entry.hasResult,
      )
      .sort((a, b) => b.startedMs - a.startedMs)[0];
    if (session) {
      await get().openSession(session.id);
    } else {
      set({
        activeSessionId: null,
        session: null,
        overview: null,
        scanning: false,
        progress: null,
        mapTrail: [],
      });
    }
  },

  scan: async (volumeId, path) => {
    try {
      const session = await commands.startScan({ volumeId, path });
      set((state) => ({
        view: "disks",
        sessions: [
          session,
          ...state.sessions.filter((entry) => entry.id !== session.id),
        ],
        activeSessionId: session.id,
        session,
        overview: null,
        scanning: true,
        progress: session.progress,
        selectedVolumeId: session.volume?.id ?? state.selectedVolumeId,
        mapTrail: [{ id: 0, label: session.rootName }],
      }));
      get().addToast("info", String(i18n.t("toast.scanStarted")));
    } catch (error) {
      get().addToast("error", errorMessage(error));
    }
  },

  cancelScan: async () => {
    const { activeSessionId } = get();
    if (!activeSessionId) return;
    try {
      await commands.cancelScan(activeSessionId);
    } catch (error) {
      get().addToast("error", errorMessage(error));
    }
  },

  rescan: async () => {
    const { session, selectedVolumeId } = get();
    if (session?.scope === "folder") {
      await get().scan(undefined, session.root);
    } else {
      await get().scan(session?.volume?.id ?? selectedVolumeId ?? undefined);
    }
  },

  openSession: async (sessionId) => {
    try {
      const session = await commands.getSession(sessionId);
      const overview = session.hasResult
        ? await commands.overview(sessionId)
        : null;
      set((state) => ({
        activeSessionId: sessionId,
        session,
        overview,
        overviews: overview
          ? { ...state.overviews, [sessionId]: overview }
          : state.overviews,
        scanning: session.status === "running",
        progress: session.progress,
        selectedVolumeId: session.volume?.id ?? get().selectedVolumeId,
        mapTrail: [{ id: 0, label: session.rootName }],
        largestRoot: 0,
        largestRootLabel: "",
      }));
    } catch (error) {
      get().addToast("error", errorMessage(error));
    }
  },

  refreshOverview: async () => {
    const { activeSessionId } = get();
    if (!activeSessionId) return;
    try {
      const overview = await commands.overview(activeSessionId);
      set((state) => ({
        overview,
        overviews: { ...state.overviews, [activeSessionId]: overview },
      }));
    } catch (error) {
      get().addToast("error", errorMessage(error));
    }
  },

  handleProgress: (event) => {
    set((state) => {
      const sessions = state.sessions.map((entry) =>
        entry.id === event.sessionId
          ? { ...entry, progress: event.progress, status: "running" as const }
          : entry,
      );
      if (state.session?.id !== event.sessionId) {
        return { sessions };
      }
      return {
        sessions,
        session: {
          ...state.session,
          progress: event.progress,
          status: "running",
        },
        progress: event.progress,
        scanning: true,
      };
    });
  },

  handleFinished: (event) => {
    const { activeSessionId, session } = get();
    const matches =
      session?.id === event.sessionId || activeSessionId === event.sessionId;
    set((state) => ({
      sessions: [
        event.snapshot,
        ...state.sessions.filter((entry) => entry.id !== event.snapshot.id),
      ],
      ...(matches
        ? {
            session: event.snapshot,
            overview: event.overview ?? state.overview,
            overviews: event.overview
              ? { ...state.overviews, [event.snapshot.id]: event.overview }
              : state.overviews,
            scanning: false,
            progress: event.snapshot.progress,
            activeSessionId: event.snapshot.id,
          }
        : {}),
    }));
    if (matches) {
      if (event.snapshot.status === "completed") {
        get().addToast("success", String(i18n.t("toast.scanComplete")));
        if (!event.overview) void get().refreshOverview();
      } else if (event.snapshot.status === "cancelled") {
        get().addToast("warning", String(i18n.t("toast.scanCancelled")));
        void get().refreshOverview();
      } else {
        get().addToast("error", String(i18n.t("errors.scanFailed")));
      }
      void get().refreshVolumes();
    }
  },

  updateSettings: async (patch) => {
    const previous = get().settings;
    const next: Settings = { ...previous, ...patch };
    try {
      const saved = await commands.setSettings(next);
      const language = detectLanguage(saved.language);
      const theme = resolveTheme(saved.theme);
      applyTheme(theme);
      applyLanguage(language);
      set({
        settings: saved,
        language,
        theme,
        units: resolveUnits(saved, get().appInfo?.platform ?? "macos"),
      });
      get().addToast("success", String(i18n.t("toast.settingsSaved")));
    } catch (error) {
      set({ settings: previous });
      get().addToast("error", errorMessage(error));
    }
  },

  addToast: (kind, message) => {
    const id = toastId++;
    set((state) => ({ toasts: [...state.toasts, { id, kind, message }] }));
    window.setTimeout(() => get().dismissToast(id), 5000);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    })),

  openMapNode: (id, label) =>
    set((state) => ({ mapTrail: [...state.mapTrail, { id, label }] })),
  mapUpTo: (index) =>
    set((state) => ({
      mapTrail:
        index >= 0
          ? state.mapTrail.slice(0, index + 1)
          : state.mapTrail.slice(0, 1),
    })),
  setMapMode: (mode) => set({ mapMode: mode }),

  setLargest: (patch) => set(patch),
}));

/// Called from the app shell when the OS colour scheme changes and the user
/// follows the system setting.
export function syncSystemTheme(): void {
  const { settings } = useAppStore.getState();
  if (settings.theme !== "system") return;
  const theme = systemTheme();
  applyTheme(theme);
  useAppStore.setState({ theme });
}

export function currentLocale(): string {
  return useAppStore.getState().language;
}
