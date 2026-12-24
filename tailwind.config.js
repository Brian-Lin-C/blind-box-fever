/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        fantasy: ['"Noto Serif SC"', '"STKaiti"', 'KaiTi', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
