import { Icon } from "./Icon";

interface StateViewProps {
  icon: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  tone?: "neutral" | "error" | "warning";
  compact?: boolean;
}

export function StateView({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  tone = "neutral",
  compact = false,
}: StateViewProps) {
  const iconTone =
    tone === "error"
      ? "text-danger"
      : tone === "warning"
        ? "text-warning"
        : "text-primary";
  return (
    <div
      className={`flex flex-col items-center justify-center text-center gap-gutter-md ${
        compact ? "py-gutter-xl" : "py-section px-gutter-xl"
      }`}
    >
      <span className="w-14 h-14 rounded-lg bg-surface-low border border-outline-variant flex items-center justify-center">
        <Icon name={icon} className={`text-[28px] ${iconTone}`} />
      </span>
      <div className="flex flex-col gap-gutter-xs max-w-md">
        <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
        {description ? (
          <p className="font-body text-body-md text-on-surface-variant">
            {description}
          </p>
        ) : null}
      </div>
      {(actionLabel && onAction) || (secondaryLabel && onSecondary) ? (
        <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
          {actionLabel && onAction ? (
            <button type="button" className="btn-primary" onClick={onAction}>
              {actionLabel}
            </button>
          ) : null}
          {secondaryLabel && onSecondary ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={onSecondary}
            >
              {secondaryLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
