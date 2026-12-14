/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-urbanist)", "system-ui", "sans-serif"],
        numeric: ["var(--font-urbanist)", "system-ui", "sans-serif"],
      },
      fontWeight: {
        light: "300",
        normal: "400",
        medium: "500",
      },
      colors: {
        brand: {
          blue: "#3A90C3",
          green: "#44BE4A",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          alt: "#F9FAFB",
        },
        border: {
          DEFAULT: "#E5E7EB",
          strong: "#D1D5DB",
        },
        text: {
          primary: "#0F172A",
          // Darkened for glass: muted was #94A3B8 (2.3:1 on frosted cards), now ~4:1; secondary keeps a clear step above it.
          secondary: "#526072",
          muted: "#6B7A90",
        },
        success: "#10B981",
        warning: "#F59E0B",
        danger: "#EF4444",
        info: "#3B82F6",
        purple: "#8B5CF6",
      },
      backgroundImage: {
        "brand-gradient":
          "linear-gradient(90deg, #3A90C3 0%, #44BE4A 100%)",
        "brand-gradient-diag":
          "linear-gradient(135deg, #3A90C3 0%, #44BE4A 100%)",
        "brand-gradient-tint":
          "linear-gradient(90deg, #3A90C310 0%, #44BE4A10 100%)",
        "sidebar-gradient":
          "radial-gradient(120% 80% at 50% 110%, rgba(68, 190, 74, 0.28) 0px, transparent 60%), radial-gradient(90% 60% at 0px 0px, rgba(58, 144, 195, 0.3) 0px, transparent 60%), linear-gradient(180deg, rgba(14, 34, 40, 0.8) 0%, rgba(11, 26, 31, 0.88) 100%)",
      },
      boxShadow: {
        card: "0 2px 8px -2px rgba(15, 23, 42, 0.06), 0 4px 16px -4px rgba(15, 23, 42, 0.04)",
        cardHover:
          "0 4px 16px -4px rgba(15, 23, 42, 0.10), 0 8px 32px -8px rgba(15, 23, 42, 0.06)",
        modal: "0 2px 6px rgba(15, 23, 42, 0.08), 0 32px 64px -16px rgba(15, 23, 42, 0.38), 0 0 0 1px rgba(15, 23, 42, 0.04)",
        dropdown: "0 8px 24px -8px rgba(15, 23, 42, 0.12)",
        iconBtn: "0 1px 3px 0 rgba(15, 23, 42, 0.05)",
        icon: "0 6px 14px -4px rgba(58, 144, 195, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35)",
        btn: "0 8px 18px -8px rgba(58, 144, 195, 0.7), 0 2px 4px rgba(15, 23, 42, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.3)",
        drag: "0 12px 32px -8px rgba(58, 144, 195, 0.25)",
        sidebar: "0 30px 60px -20px rgba(14, 37, 51, 0.55), 0 8px 20px -8px rgba(14, 37, 51, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)",
      },
      borderRadius: {
        "2xl": "16px",
        "3xl": "20px",
      },
    },
  },
  plugins: [],
};
