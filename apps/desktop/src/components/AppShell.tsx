import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Icon } from "./Icon";
import { NavRail } from "./NavRail";
import { ToastStack } from "./ToastStack";
import { TopBar } from "./TopBar";
import { onFolderDrop } from "../lib/ipc";
import { useAppStore } from "../store/app";
import { CleanupView } from "../views/CleanupView";
import { LargestView } from "../views/LargestView";
import { MapView } from "../views/MapView";
import { OverviewView } from "../views/OverviewView";
import { SettingsView } from "../views/SettingsView";

export function AppShell() {
  const { t } = useTranslation();
  const view = useAppStore((state) => state.view);
  const navigate = useAppStore((state) => state.navigate);
  const scan = useAppStore((state) => state.scan);
  const cancelScan = useAppStore((state) => state.cancelScan);
  const selectedVolumeId = useAppStore((state) => state.selectedVolumeId);
  const session = useAppStore((state) => state.session);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    void onFolderDrop({
      onOver: () => setDragging(true),
      onLeave: () => setDragging(false),
      onDrop: (path) => {
        setDragging(false);
        void scan(undefined, path);
      },
    }).then((unlisten) => {
      if (active) dispose = unlisten;
      else unlisten();
    });
    return () => {
      active = false;
      dispose?.();
    };
  }, [scan]);

  const startScan = () => {
    if (selectedVolumeId) {
      void scan(selectedVolumeId);
      return;
    }
    if (session?.scope === "folder") {
      void scan(undefined, session.root);
      return;
    }
    navigate("disks");
  };

  return (
    <div className="h-screen flex bg-surface text-on-surface">
      <NavRail onNavigate={navigate} />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          onScan={startScan}
          onCancel={() => {
            void cancelScan();
          }}
        />
        <div className="flex-1 min-h-0 flex flex-col">
          {view === "disks" ? <OverviewView /> : null}
          {view === "map" ? <MapView /> : null}
          {view === "largest" ? <LargestView /> : null}
          {view === "cleanup" ? <CleanupView /> : null}
          {view === "settings" ? <SettingsView /> : null}
        </div>
      </div>
      <ToastStack />
      {dragging ? (
        <div className="fixed inset-0 z-50 bg-primary/20 backdrop-blur-sm flex items-center justify-center p-gutter-xl pointer-events-none">
          <div className="bg-surface-lowest border-2 border-dashed border-primary rounded-xl px-section py-gutter-xl flex flex-col items-center gap-gutter-sm shadow-2xl">
            <Icon name="folder_open" className="text-display-lg text-primary" />
            <p className="font-headline text-title-lg text-on-surface">
              {t("overview.chooseFolder")}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t("scan.targetRequired")}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
