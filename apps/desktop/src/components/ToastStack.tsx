import { useTranslation } from "react-i18next";

import { useAppStore } from "../store/app";
import { Icon } from "./Icon";

export function ToastStack() {
  const { t } = useTranslation();
  const toasts = useAppStore((state) => state.toasts);
  const dismiss = useAppStore((state) => state.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex w-max max-w-[22rem] flex-col items-stretch gap-2"
      role="region"
      aria-label={t("app.tagline")}
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const tone =
          toast.kind === "success"
            ? "text-success"
            : toast.kind === "error"
              ? "text-danger"
              : toast.kind === "warning"
                ? "text-warning"
                : "text-primary";
        return (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            className="flex w-full items-center gap-2.5 rounded-[13px] border border-outline-variant bg-surface-lowest px-3 py-2.5 shadow-md"
          >
            <Icon
              name={
                toast.kind === "success"
                  ? "check_circle"
                  : toast.kind === "error"
                    ? "error"
                    : toast.kind === "warning"
                      ? "warning"
                      : "info"
              }
              filled={toast.kind !== "info"}
              className={`shrink-0 text-[16px] ${tone}`}
            />
            <p className="flex-1 font-body text-[12px] leading-[1.35] text-on-surface">
              {toast.message}
            </p>
            <button
              type="button"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-on-surface-variant/60 transition-colors hover:bg-surface-low hover:text-on-surface"
              aria-label={t("common.close")}
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="close" className="text-[13px]" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
