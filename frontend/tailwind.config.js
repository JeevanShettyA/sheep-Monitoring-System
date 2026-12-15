/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#15253D',
          800: '#223A5E', // Primary navy
          700: '#355982', // Secondary navy
          600: '#4D79A8', // Steel blue
        },
        brand: {
          primary: '#223A5E',
          secondary: '#355982',
          steel: '#4D79A8',
          blue: '#6E9ECC',
          lightBlue: '#9FC0E3',
          paleBlue: '#D0E1F2',
          bg: '#F3F8FD',
        },
        sheep: {
          walking: '#4D79A8',
          running: '#2B6CB0',
          standing: '#319795',
          lying: '#805AD5',
          resting: '#4A5568',
          grazing: '#38A169',
          unknown: '#A0AEC0',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 2px 8px -1px rgba(34, 58, 94, 0.08), 0 1px 4px -1px rgba(34, 58, 94, 0.04)',
        'card-hover': '0 6px 16px -2px rgba(34, 58, 94, 0.12), 0 2px 6px -1px rgba(34, 58, 94, 0.06)',
      }
    },
  },
  plugins: [],
}

