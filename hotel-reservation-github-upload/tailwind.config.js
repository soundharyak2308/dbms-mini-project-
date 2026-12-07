/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: '#0F172A',
        gold: {
          50: '#FBF8F1',
          100: '#F5EEDB',
          200: '#EAD9B0',
          300: '#DDC07E',
          400: '#CE9F4A',
          500: '#B8842E',
          600: '#9A6822',
          700: '#7C4F1E',
        },
        ivory: '#FAF8F5',
      },
    },
  },
  plugins: [],
};
