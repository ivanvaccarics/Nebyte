import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { AppShell } from "./components/AppShell";
import { Icon } from "./components/Icon";
import { onEvent } from "./lib/ipc";
import type { ScanFinishedEvent, ScanProgressEvent } from "./lib/types";
import { syncSystemTheme } from "./store/app";
import { useAppStore } from "./store/app";

const TITLES: Record<string, string> = {
  disks: "overview.title",
  map: "map.title",
  largest: "largest.title",
  cleanup: "cleanup.title",
  settings: "settings.title",
};

export default function App() {
  const { t, i18n } = useTranslation();
  const ready = useAppStore((state) => state.ready);
  const bootError = useAppStore((state) => state.bootError);
  const view = useAppStore((state) => state.view);
  const language = useAppStore((state) => state.language);
  const bootstrap = useAppStore((state) => state.bootstrap);
  const refreshVolumes = useAppStore((state) => state.refreshVolumes);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    let active = true;
    const disposers: (() => void)[] = [];
    void onEvent<ScanProgressEvent>("scan-progress", (event) => {
      useAppStore.getState().handleProgress(event);
    }).then((dispose) => {
      if (active) disposers.push(dispose);
      else dispose();
    });
    void onEvent<ScanFinishedEvent>("scan-finished", (event) => {
      useAppStore.getState().handleFinished(event);
    }).then((dispose) => {
      if (active) disposers.push(dispose);
      else dispose();
    });
    return () => {
      active = false;
      disposers.forEach((dispose) => dispose());
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => syncSystemTheme();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshVolumes();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [refreshVolumes]);

  useEffect(() => {
    document.title = `${t(TITLES[view] ?? "app.name")} — Nebyte`;
  }, [i18n.language, language, t, view]);

  if (!ready) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-gutter-md bg-surface text-on-surface">
        <span className="w-16 h-16 rounded-lg bg-primary text-on-primary flex items-center justify-center">
          <Icon name="schedule" className="text-display-lg" />
        </span>
        <p className="font-headline text-headline-md">Nebyte</p>
        <p className="font-body text-body-sm text-on-surface-variant">
          {t("common.loading")}
        </p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="h-screen flex items-center justify-center bg-surface p-gutter-xl">
        <div className="card card-pad max-w-lg flex flex-col items-center gap-gutter-md text-center">
          <span className="w-12 h-12 rounded-md bg-danger-container text-on-danger-container flex items-center justify-center">
            <Icon name="error" className="text-title-lg" />
          </span>
          <h1 className="font-headline text-title-lg text-on-surface">
            {t("errors.loadFailed")}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {bootError}
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              void bootstrap();
            }}
          >
            {t("common.retry")}
          </button>
        </div>
      </div>
    );
  }

  return <AppShell />;
}
