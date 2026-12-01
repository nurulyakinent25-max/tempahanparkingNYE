/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./pages/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Hijau jenama Nurul Yaqeen (dari logo)
        brand: {
          50: "#EEF5F1", 100: "#D7E8DE", 200: "#B0D1BE", 300: "#7FB396", 400: "#4E9270",
          500: "#2F7556", 600: "#1E5E43", 700: "#174C37", 800: "#133D2D", 900: "#0E2E22",
        },
        // Emas jenama (dari logo)
        gold: { 100: "#F6ECD3", 300: "#E3C47E", 400: "#D4AE57", 500: "#C69A3C", 600: "#A87F2A", 700: "#86651F" },
        paper: "#F3F5F1",
        ink: "#16201B",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Barlow Condensed"', '"Plus Jakarta Sans"', "ui-sans-serif", "sans-serif"],
      },
    },
  },
  plugins: [],
};
