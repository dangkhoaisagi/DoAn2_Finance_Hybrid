/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"],
      },
      colors: {
        obsidian: {
          950: "#090C12",
          900: "#111622",
          850: "#151C2C",
          800: "#1B2436",
          700: "#26324A",
        },
      },
    },
  },
  plugins: [],
};
