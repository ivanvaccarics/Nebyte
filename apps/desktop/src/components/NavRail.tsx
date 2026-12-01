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
  const settingsActive = view === "settings";

  return (
    <aside className="w-[72px] shrink-0 bg-surface-lowest border-r border-outline-variant flex flex-col items-center justify-between pb-5 pt-4">
      <div className="flex flex-col items-center gap-7">
        <button
          type="button"
          onClick={() => onNavigate("disks")}
          aria-label={t("app.name")}
          className="brand-mark w-10 h-10 rounded-xl flex items-center justify-center text-on-primary shadow-lg shadow-primary/25 transition-transform duration-state-change hover:scale-105"
        >
          <span className="font-headline text-[19px] font-extrabold leading-none">
            N
          </span>
        </button>
        <nav
          aria-label={t("nav.primary")}
          className="flex flex-col items-center gap-1.5"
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
                className={`relative w-14 rounded-xl py-2 flex flex-col items-center gap-1 transition-colors duration-state-change cursor-pointer ${
                  active
                    ? "bg-surface-container text-primary"
                    : "text-on-surface-variant hover:bg-surface-low hover:text-on-surface"
                }`}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-primary"
                  />
                ) : null}
                <Icon
                  name={item.icon}
                  filled={active}
                  className="text-[22px]"
                />
                <span className="text-[9px] font-semibold tracking-[0.06em]">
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
        aria-current={settingsActive ? "page" : undefined}
        aria-label={t("nav.settings")}
        title={t("nav.settings")}
        className={`icon-button w-11 h-11 rounded-xl ${
          settingsActive ? "bg-surface-container text-primary" : ""
        }`}
      >
        <Icon name="tune" filled={settingsActive} className="text-[20px]" />
      </button>
    </aside>
  );
}
