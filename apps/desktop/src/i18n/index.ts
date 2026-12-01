import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./en.json";
import it from "./it.json";

export type Language = "it" | "en";

export function detectLanguage(setting: string): Language {
  if (setting === "it" || setting === "en") return setting;
  const navigatorLanguage =
    typeof navigator !== "undefined" ? navigator.language : "en";
  return navigatorLanguage.toLowerCase().startsWith("it") ? "it" : "en";
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    it: { translation: it },
  },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
