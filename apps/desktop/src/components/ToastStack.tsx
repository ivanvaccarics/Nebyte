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
      className="fixed bottom-gutter-xl right-gutter-xl z-50 flex flex-col gap-gutter-sm max-w-sm"
      role="region"
      aria-label={t("app.tagline")}
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.kind === "error" ? "alert" : "status"}
          className="flex items-start gap-gutter-sm rounded-md border border-outline-variant bg-surface-lowest shadow-lg px-gutter-md py-gutter-sm"
        >
          <Icon
            name={
              toast.kind === "success"
                ? "check_circle"
                : toast.kind === "error"
                  ? "error"
                  : "info"
            }
            className={`text-title-lg ${
              toast.kind === "success"
                ? "text-success"
                : toast.kind === "error"
                  ? "text-danger"
                  : "text-primary"
            }`}
          />
          <p className="flex-1 font-body text-body-sm text-on-surface">
            {toast.message}
          </p>
          <button
            type="button"
            className="icon-button !w-7 !h-7"
            aria-label={t("common.close")}
            onClick={() => dismiss(toast.id)}
          >
            <Icon name="close" className="text-body-md" />
          </button>
        </div>
      ))}
    </div>
  );
}
