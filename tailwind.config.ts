import type { Config } from "tailwindcss";

// "Lantern" tokens — mirrors theme_tokens in Supabase
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: "#0B0C10",
        slate: { DEFAULT: "#15171E", 2: "#1D2029" },
        line: "#262934",
        paper: "#F3EFE6",
        muted: "#9A9890",
        soft: "#B9B5AA",
        lantern: { DEFAULT: "#FFB547", ink: "#8A5200" },
        dusk: "#8E83FF",
        fair: "#5FD39A",
        bad: "#E9705B",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        sans: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
