import { Icon } from "./Icon";

interface FilterChipProps {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  icon?: string;
  dotColor?: string;
  count?: number;
  disabled?: boolean;
  title?: string;
  pressed?: boolean;
}

export function FilterChip({
  active = false,
  onClick,
  children,
  icon,
  dotColor,
  count,
  disabled,
  title,
  pressed,
}: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={pressed ?? active}
      className={`chip ${active ? "chip-active" : "hover:border-primary"} disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {icon ? <Icon name={icon} className="text-body-md" /> : null}
      {dotColor ? (
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
          aria-hidden="true"
        />
      ) : null}
      <span>{children}</span>
      {typeof count === "number" ? (
        <span
          className={`tabular-nums ${active ? "opacity-80" : "text-on-surface-variant"}`}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}
