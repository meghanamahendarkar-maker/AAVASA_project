/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0B0D',
        charcoal: '#121216',
        surface: '#16161B',
        elevated: '#1E1E25',
        gold: {
          DEFAULT: '#C9A96E',
          light: '#DFC592',
          muted: '#8F774B',
          dark: '#3D3220',
        },
        ivory: '#F4EFE6',
        stone: '#9A958C',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 24px 60px -18px rgba(0,0,0,0.75)',
        gold: '0 0 28px -8px rgba(201,169,110,0.38)',
      },
    },
  },
  plugins: [],
};
