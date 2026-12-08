import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        blush: '#FFF4F7', // fondo general (rosa muy clarito)
        ink: '#3B2A33', // texto (ciruela oscuro, más cálido que el azul anterior)
        rose: { DEFAULT: '#D4608B', dark: '#B84673', soft: '#F8C9D8' },
        sun: { DEFAULT: '#F8C77E', dark: '#EDB35E' },
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
