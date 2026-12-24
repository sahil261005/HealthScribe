import forms from '@tailwindcss/forms'
import plugin from 'tailwindcss/plugin'

// the look is based on a marked up prescription: blue-ish paper, dark ink, ballpoint blue
// and one yellow highlighter. yellow always means "this came from your document",
// so please don't use it just for decoration

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#EEF2F5',
        sheet: '#FFFFFF',
        ink: '#0F1E2B',
        soft: '#52636F',
        line: '#D3DCE3',
        blue: { DEFAULT: '#0B62C4', dark: '#094E9C', wash: '#E4EEF9' },
        marker: '#FFE45C',
        alert: { DEFAULT: '#B92D17', wash: '#FCECE8' },
        ok: '#0B7A5E',
      },
      fontFamily: {
        display: ['"Familjen Grotesk"', '"IBM Plex Sans Devanagari"', 'sans-serif'],
        sans: ['"IBM Plex Sans"', '"IBM Plex Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '6px', lg: '10px' },
      maxWidth: { page: '1240px' },
      transitionTimingFunction: { out: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    },
  },
  plugins: [
    forms({ strategy: 'class' }),
    // touch: = phones and tablets. not under screens, that turns off max-sm: and max-lg: everywhere
    plugin(({ addVariant }) => addVariant('touch', '@media (pointer: coarse)')),
  ],
}
