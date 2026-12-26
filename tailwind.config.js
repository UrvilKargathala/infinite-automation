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
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        numeric: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontWeight: {
        light: "300",
        normal: "400",
        medium: "500",
      },
      colors: {
        brand: {
          // Same blue as the logo and the quotation PDF. White text on it is 5.9:1.
          blue: "#1C5FCC",
          dark: "#174FAB",
          tint: "#EAF1FC",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          alt: "#F7F8FA",
          page: "#F3F4F6",
          warn: "#FFF8EB",
        },
        border: {
          DEFAULT: "#E5E7EB",
          strong: "#D1D5DB",
        },
        text: {
          primary: "#16181D",
          secondary: "#5C626B",
          muted: "#6B7280",
        },
        success: "#10B981",
        warning: "#F59E0B",
        danger: "#EF4444",
        info: "#3B82F6",
        purple: "#8B5CF6",
      },
      // Status colours as text need to be darker than the fills to stay readable (5:1 or better on white).
      textColor: {
        success: "#047857",
        warning: "#A24A08",
        danger: "#C81E1E",
        info: "#1D4ED8",
        purple: "#6D3FD9",
      },
      boxShadow: {
        card: "0 1px 2px rgba(22, 24, 29, 0.04)",
        cardHover: "0 2px 4px rgba(22, 24, 29, 0.04), 0 8px 20px -8px rgba(22, 24, 29, 0.12)",
        modal: "0 24px 64px -16px rgba(22, 24, 29, 0.32), 0 0 0 1px rgba(22, 24, 29, 0.04)",
        dropdown: "0 12px 32px -8px rgba(22, 24, 29, 0.18)",
        iconBtn: "0 1px 2px rgba(22, 24, 29, 0.05)",
        btn: "0 1px 2px rgba(22, 24, 29, 0.12)",
        drag: "0 12px 32px -8px rgba(22, 24, 29, 0.24)",
      },
      borderRadius: {
        "2xl": "16px",
        "3xl": "20px",
      },
    },
  },
  plugins: [],
};
