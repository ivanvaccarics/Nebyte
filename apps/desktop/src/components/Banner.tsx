import { useTranslation } from "react-i18next";

import { Icon } from "./Icon";

export type BannerTone = "info" | "warning" | "error" | "success";

interface BannerProps {
  tone?: BannerTone;
  icon?: string;
  title?: string;
  children: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

const TONES: Record<BannerTone, { box: string; icon: string }> = {
  info: {
    box: "bg-surface-low border-outline-variant text-on-surface",
    icon: "text-primary",
  },
  warning: {
    box: "bg-warning/10 border-warning/40 text-on-surface",
    icon: "text-warning",
  },
  error: {
    box: "bg-danger-container border-danger/40 text-on-danger-container",
    icon: "text-danger",
  },
  success: {
    box: "bg-success/10 border-success/40 text-on-surface",
    icon: "text-success",
  },
};

export function Banner({
  tone = "info",
  icon = "info",
  title,
  children,
  actionLabel,
  onAction,
  onDismiss,
}: BannerProps) {
  const { t } = useTranslation();
  const palette = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-gutter-md rounded-lg border px-gutter-lg py-gutter-md ${palette.box}`}
    >
      <Icon name={icon} className={`text-title-lg shrink-0 ${palette.icon}`} />
      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
        {title ? <p className="font-label text-label-lg">{title}</p> : null}
        <div className="font-body text-body-sm text-on-surface-variant">
          {children}
        </div>
      </div>
      <div className="flex items-center gap-gutter-sm shrink-0">
        {actionLabel && onAction ? (
          <button
            type="button"
            className="btn-secondary !py-gutter-xs"
            onClick={onAction}
          >
            {actionLabel}
          </button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            className="icon-button"
            aria-label={t("common.dismiss")}
            onClick={onDismiss}
          >
            <Icon name="close" className="text-title-md" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
