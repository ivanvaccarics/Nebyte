/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Semantic tokens. Light/dark values live in index.css; every screen
        // uses the same class and the theme switch changes the variables.
        surface: "rgb(var(--surface) / <alpha-value>)",
        "surface-dim": "rgb(var(--surface-dim) / <alpha-value>)",
        "surface-bright": "rgb(var(--surface-bright) / <alpha-value>)",
        "surface-lowest": "rgb(var(--surface-lowest) / <alpha-value>)",
        "surface-low": "rgb(var(--surface-low) / <alpha-value>)",
        "surface-container": "rgb(var(--surface-container) / <alpha-value>)",
        "surface-high": "rgb(var(--surface-high) / <alpha-value>)",
        "surface-highest": "rgb(var(--surface-highest) / <alpha-value>)",
        "on-surface": "rgb(var(--on-surface) / <alpha-value>)",
        "on-surface-variant": "rgb(var(--on-surface-variant) / <alpha-value>)",
        surfaceVariant: "rgb(var(--surface-variant) / <alpha-value>)",
        outline: "rgb(var(--outline) / <alpha-value>)",
        "outline-variant": "rgb(var(--outline-variant) / <alpha-value>)",
        primary: "rgb(var(--primary) / <alpha-value>)",
        "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
        "primary-container": "rgb(var(--primary-container) / <alpha-value>)",
        "on-primary-container":
          "rgb(var(--on-primary-container) / <alpha-value>)",
        secondary: "rgb(var(--secondary) / <alpha-value>)",
        "on-secondary": "rgb(var(--on-secondary) / <alpha-value>)",
        "secondary-container":
          "rgb(var(--secondary-container) / <alpha-value>)",
        "on-secondary-container":
          "rgb(var(--on-secondary-container) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        "on-danger": "rgb(var(--on-danger) / <alpha-value>)",
        "danger-container": "rgb(var(--danger-container) / <alpha-value>)",
        "on-danger-container":
          "rgb(var(--on-danger-container) / <alpha-value>)",
        warning: "rgb(var(--warning) / <alpha-value>)",
        success: "rgb(var(--success) / <alpha-value>)",
        inverse: "rgb(var(--inverse) / <alpha-value>)",
        "on-inverse": "rgb(var(--on-inverse) / <alpha-value>)",
        // Chart tokens (DS-02 / DS-03), one per category on every screen.
        "chart-apps": "var(--chart-apps)",
        "chart-media": "var(--chart-media)",
        "chart-system": "var(--chart-system)",
        "chart-dev": "var(--chart-dev)",
        "chart-archives": "var(--chart-archives)",
        "chart-documents": "var(--chart-documents)",
        "chart-caches": "var(--chart-caches)",
        "chart-other": "var(--chart-other)",
        "chart-unscanned": "var(--chart-unscanned)",
        "chart-code": "var(--chart-code)",
        "chart-code-alt": "var(--chart-code-alt)",
        "on-chart": "rgb(var(--on-chart) / <alpha-value>)",
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "10px",
        md: "10px",
        lg: "18px",
        xl: "22px",
        full: "9999px",
      },
      spacing: {
        "gutter-xs": "4px",
        "gutter-sm": "8px",
        "gutter-md": "12px",
        "gutter-lg": "16px",
        "gutter-xl": "24px",
        section: "32px",
        "page-margin": "24px",
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', "sans-serif"],
        headline: ['"Plus Jakarta Sans"', "sans-serif"],
        title: ['"Instrument Sans"', "sans-serif"],
        body: ['"Instrument Sans"', "sans-serif"],
        label: ['"Instrument Sans"', "sans-serif"],
        mono: ['"Source Code Pro"', "monospace"],
      },
      fontSize: {
        "display-lg": [
          "40px",
          { lineHeight: "44px", letterSpacing: "-0.75px", fontWeight: "700" },
        ],
        "headline-lg": [
          "28px",
          { lineHeight: "34px", letterSpacing: "-0.4px", fontWeight: "700" },
        ],
        "headline-md": [
          "24px",
          { lineHeight: "30px", letterSpacing: "-0.5px", fontWeight: "700" },
        ],
        "title-lg": [
          "18px",
          { lineHeight: "24px", letterSpacing: "-0.1px", fontWeight: "600" },
        ],
        "title-md": [
          "16px",
          { lineHeight: "22px", letterSpacing: "0px", fontWeight: "600" },
        ],
        "body-lg": [
          "15px",
          { lineHeight: "22px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "body-md": [
          "14px",
          { lineHeight: "20px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "body-sm": [
          "12px",
          { lineHeight: "16px", letterSpacing: "0.1px", fontWeight: "400" },
        ],
        "label-lg": [
          "14px",
          { lineHeight: "20px", letterSpacing: "0.1px", fontWeight: "600" },
        ],
        "label-md": [
          "12px",
          { lineHeight: "16px", letterSpacing: "0.25px", fontWeight: "600" },
        ],
        "label-sm": [
          "11px",
          { lineHeight: "14px", letterSpacing: "0.4px", fontWeight: "600" },
        ],
        "mono-md": [
          "13px",
          { lineHeight: "18px", letterSpacing: "0px", fontWeight: "500" },
        ],
        "mono-sm": [
          "12px",
          { lineHeight: "16px", letterSpacing: "0px", fontWeight: "400" },
        ],
      },
      transitionDuration: {
        "state-change": "100ms",
        "surface-enter": "220ms",
        "surface-exit": "150ms",
      },
      transitionTimingFunction: {
        "state-change": "ease-out",
        "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
        "surface-exit": "cubic-bezier(0.3, 0, 1, 1)",
      },
    },
  },
  plugins: [],
};
