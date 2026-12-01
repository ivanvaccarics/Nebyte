import { useEffect, useRef } from "react";

import { Icon } from "./Icon";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  ariaLabel: string;
  onClose: () => void;
}

export function ContextMenu({
  x,
  y,
  items,
  ariaLabel,
  onClose,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointer = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", handlePointer);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", onClose);
    menuRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
    return () => {
      window.removeEventListener("mousedown", handlePointer);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  if (typeof window === "undefined") return null;
  const width = 240;
  const height = items.length * 38 + 12;
  const left = Math.min(Math.max(8, x), window.innerWidth - width - 8);
  const top = Math.min(Math.max(8, y), window.innerHeight - height - 8);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className="fixed z-50 w-60 rounded-md border border-outline-variant bg-surface-lowest shadow-xl p-gutter-xs"
      style={{ left, top }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            item.onSelect();
            onClose();
          }}
          className={`w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-sm font-body text-body-md text-left transition-colors duration-state-change disabled:opacity-40 disabled:cursor-not-allowed ${
            item.danger
              ? "text-danger hover:bg-danger-container"
              : "text-on-surface hover:bg-surface-low"
          }`}
        >
          {item.icon ? (
            <Icon name={item.icon} className="text-title-md" />
          ) : null}
          <span className="truncate">{item.label}</span>
        </button>
      ))}
    </div>
  );
}
