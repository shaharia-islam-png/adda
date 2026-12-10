/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // ===== ADDA design tokens (single source of truth) =====
        // Deep Olive — dark brand surfaces + incoming message bubbles
        olive: {
          DEFAULT: "#57560f",
          50: "#f5f6e8",
          100: "#e6e7c6",
          200: "#cdcea4",
          300: "#aeb37c",
          400: "#8f9440",
          500: "#767c22",
          600: "#57560f",
          700: "#46450c",
          800: "#35340b",
          900: "#26250a",
        },
        // Lime — primary accent (buttons, highlights, active states)
        lime: {
          DEFAULT: "#bfbd40",
          50: "#fafae8",
          100: "#f4f4cf",
          200: "#e8e8a0",
          300: "#dbd96e",
          400: "#cfc950",
          500: "#bfbd40",
          600: "#98962d",
          700: "#74731f",
        },
        // Periwinkle — outgoing message bubbles
        peri: {
          DEFAULT: "#adaeeb",
          50: "#f5f5fe",
          100: "#e8e8fd",
          200: "#d6d7f7",
          300: "#adaeeb",
          400: "#9596e1",
          500: "#7e7fd4",
        },
        // Mint — light panels, chat background
        mint: {
          DEFAULT: "#e6fccf",
          50: "#f7fdef",
          100: "#e6fccf",
          200: "#d6f4bc",
          300: "#c0e9a0",
          400: "#a8d982",
        },
        paper: "#fafcef", // Page background
        surface: "#ffffff", // Light surface
        sand: "#f1f5dd", // Secondary background / hover
        line: "#e0e4ba", // Border
        muted: "#71703a", // Secondary text
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Segoe UI"',
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 2px 12px rgba(38, 37, 10, 0.08)",
        panel: "0 10px 40px rgba(38, 37, 10, 0.14)",
      },
      borderRadius: {
        bubble: "18px",
      },
    },
  },
  plugins: [],
};
