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
      className="fixed bottom-6 right-6 z-50 flex max-w-sm flex-col gap-2"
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
              : "text-primary";
        return (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-lowest px-3.5 py-3 shadow-lg"
          >
            <Icon
              name={
                toast.kind === "success"
                  ? "check_circle"
                  : toast.kind === "error"
                    ? "error"
                    : "info"
              }
              filled={toast.kind !== "info"}
              className={`mt-px shrink-0 text-[18px] ${tone}`}
            />
            <p className="flex-1 font-body text-[12px] leading-snug text-on-surface">
              {toast.message}
            </p>
            <button
              type="button"
              className="icon-button !h-6 !w-6 shrink-0"
              aria-label={t("common.close")}
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="close" className="text-[14px]" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
