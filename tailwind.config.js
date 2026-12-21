/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
      colors: {
        brand: { 50: '#F2F6F2', 100: '#E1EBE3', 200: '#C3D6C7', 300: '#9AB9A1', 400: '#6C8E75', 500: '#3F6B4A', 600: '#2C5235', 700: '#1E3A24', 800: '#17301C', 900: '#112315' },
        gold: { 50: '#FBF7EC', 100: '#F4EAD2', 200: '#E9D8AE', 300: '#D9BF7E', 400: '#C9A658', 500: '#B8963E', 600: '#9A7A2C', 700: '#7A6020' },
        cream: '#F8F5EE', paper: '#F6F5F1', line: '#E8E5DC',
      },
      boxShadow: { card: '0 1px 2px rgba(30,40,30,.04), 0 4px 14px rgba(30,40,30,.05)', pop: '0 18px 48px rgba(17,35,21,.22)' },
    },
  },
  plugins: [],
}
