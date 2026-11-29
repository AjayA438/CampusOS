/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.js', './index.js', './src/**/*.{js,jsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // CampusOs palette — same roles, values taken from the original
        // Campus OS app (dark green primary scale + slate ink neutrals).
        forest: {
          DEFAULT: '#1B4332', // deep forest green — primary
          dark: '#2D6A4F', // darker green — card headers / hero cards
          deep: '#081C15', // deepest shade (splash / shadows)
        },
        cream: '#FFFFFF', // card / plate surface
        sage: '#74C69D', // mid green — accents
        sagebg: '#F1F7F2', // pale green page background
        butter: '#B7E4C7', // soft green tint — highlights / class days
        weekend: '#E6EFE8', // pale neutral — weekends
        // Legacy semantic names used by shared components
        primary: {
          DEFAULT: '#1B4332',
          50: '#F0F7F2',
          100: '#D8F3DC',
          200: '#B7E4C7',
          300: '#95D5B2',
          400: '#74C69D',
          500: '#52B788',
          600: '#40916C',
          700: '#2D6A4F',
          800: '#1B4332',
          900: '#081C15',
        },
        canvas: '#F1F7F2',
        card: '#FFFFFF',
        ink: '#0F172A',
        muted: '#94A3B8',
        line: '#B7E4C7', // soft mint outlines (replaces the old black #0F172A borders)
        danger: '#DC2626',
        warning: '#F59E0B',
      },
      fontFamily: {
        DEFAULT: ['Poppins_400Regular'],
        sans: ['Poppins_400Regular'],
        medium: ['Poppins_500Medium'],
        semibold: ['Poppins_600SemiBold'],
        bold: ['Poppins_700Bold'],
      },
      borderRadius: {
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
      boxShadow: {
        soft: '0 6px 24px rgba(8, 28, 21, 0.12)',
        card: '0 2px 12px rgba(8, 28, 21, 0.08)',
        pill: '0 4px 14px rgba(8, 28, 21, 0.20)',
        fab: '0 8px 22px rgba(8, 28, 21, 0.28)',
      },
    },
  },
  plugins: [],
};
