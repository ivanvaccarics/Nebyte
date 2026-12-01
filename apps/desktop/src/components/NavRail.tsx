import { useTranslation } from "react-i18next";

import { useAppStore, type View } from "../store/app";
import { Icon } from "./Icon";

interface NavRailProps {
  onNavigate: (view: View) => void;
}

const ITEMS: { view: View; icon: string; labelKey: string }[] = [
  { view: "disks", icon: "hard_drive", labelKey: "nav.disks" },
  { view: "map", icon: "donut_large", labelKey: "nav.map" },
  { view: "largest", icon: "bar_chart", labelKey: "nav.largest" },
];

export function NavRail({ onNavigate }: NavRailProps) {
  const { t } = useTranslation();
  const view = useAppStore((state) => state.view);

  return (
    <aside className="w-20 shrink-0 bg-surface-lowest border-r border-outline-variant flex flex-col items-center justify-between py-gutter-xl">
      <div className="flex flex-col items-center gap-gutter-xl">
        <button
          type="button"
          onClick={() => onNavigate("disks")}
          aria-label={t("app.name")}
          className="w-11 h-11 rounded-md bg-primary text-on-primary flex items-center justify-center hover:bg-primary-container transition-colors duration-state-change"
        >
          <Icon name="schedule" className="text-title-lg" />
        </button>
        <nav
          aria-label={t("nav.primary")}
          className="flex flex-col items-center gap-gutter-md"
        >
          {ITEMS.map((item) => {
            const active =
              view === item.view ||
              (item.view === "disks" && view === "cleanup");
            return (
              <button
                key={item.view}
                type="button"
                data-testid={`nav-${item.view}`}
                onClick={() => onNavigate(item.view)}
                aria-current={active ? "page" : undefined}
                className={`w-14 py-gutter-sm rounded-md flex flex-col items-center gap-gutter-xs transition-colors duration-state-change cursor-pointer ${
                  active
                    ? "bg-surface-variant text-primary"
                    : "text-on-surface-variant hover:bg-surface-low hover:text-on-surface"
                }`}
              >
                <Icon
                  name={item.icon}
                  filled={active}
                  className="text-title-lg"
                />
                <span className="font-label text-label-sm">
                  {t(item.labelKey)}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
      <button
        type="button"
        onClick={() => onNavigate("settings")}
        data-testid="nav-settings"
        aria-current={view === "settings" ? "page" : undefined}
        aria-label={t("nav.settings")}
        className={`icon-button w-11 h-11 ${
          view === "settings" ? "bg-surface-variant text-primary" : ""
        }`}
      >
        <Icon
          name="tune"
          filled={view === "settings"}
          className="text-title-md"
        />
      </button>
    </aside>
  );
}
