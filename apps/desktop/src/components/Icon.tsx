interface IconProps {
  name: string;
  className?: string;
  filled?: boolean;
  label?: string;
}

export function Icon({
  name,
  className = "",
  filled = false,
  label,
}: IconProps) {
  return (
    <span
      className={`material-symbols-outlined ${filled ? "is-filled" : ""} ${className}`}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {name}
    </span>
  );
}
