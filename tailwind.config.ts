import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        charcoal: {
          50: "#f6f6f7",
          100: "#e3e3e6",
          200: "#c7c7cd",
          300: "#a3a3ac",
          400: "#7d7d88",
          500: "#61616b",
          600: "#4c4c55",
          700: "#3d3d44",
          800: "#27272c",
          900: "#1e1e22",
          950: "#121215",
        },
        sunset: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f08a24",
          600: "#e06d16",
          700: "#ba5212",
          800: "#944116",
          900: "#783715",
        },
        gold: {
          400: "#e2b23b",
          500: "#d69c24",
          600: "#b87e19",
        },
        forest: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f08a24",
          600: "#e06d16",
          700: "#27272c",
          800: "#1e1e22",
          900: "#18181b",
          950: "#111113",
        },
        earth: {
          50: "#faf6f0",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f08a24",
        },
      },
      padding: {
        safe: "env(safe-area-inset-bottom)",
      },
    },
  },
  plugins: [],
};

export default config;
