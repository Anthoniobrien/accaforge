/** @type {import('tailwindcss').Config} */
module.exports = {
  // app.js builds most markup as template strings, so it must be scanned too.
  content: ['./index.html', './assets/js/**/*.js'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#090D12',
        surface1: '#0F141B',
        surface2: '#151C26',
      },
      backdropBlur: { xs: '2px' },
    },
  },
  plugins: [],
};
