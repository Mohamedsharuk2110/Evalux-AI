/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          dark: '#090D16',
          slate: '#0F172A',
          card: 'rgba(15, 23, 42, 0.75)',
        },
        indigo: {
          electric: '#6366F1',
        },
        cyan: {
          cyber: '#06B6D4',
        },
        emerald: {
          neon: '#10B981',
        },
        coral: {
          sunset: '#F43F5E',
        }
      },
      fontFamily: {
        sans: ['Montserrat', 'Inter', 'Outfit', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'glow-indigo': '0 0 25px -5px rgba(99, 102, 241, 0.4)',
        'glow-cyan': '0 0 25px -5px rgba(6, 182, 212, 0.4)',
        'glow-emerald': '0 0 25px -5px rgba(16, 185, 129, 0.4)',
        'glow-coral': '0 0 25px -5px rgba(244, 63, 94, 0.4)',
        '3d-card': '0 20px 40px -15px rgba(0, 0, 0, 0.6), inset 0 1px 1px 0 rgba(255, 255, 255, 0.1)',
      }
    },
  },
  plugins: [],
}
