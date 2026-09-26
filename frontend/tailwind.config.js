/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Surface system — near-black bases with slight warm undertone
        surface: {
          0: '#09090b',   // page bg — near-black, not pure
          1: '#0f1117',   // card bg
          2: '#161b27',   // input bg
          3: '#1e2536',   // elevated / hover
        },
        // Legacy background colors (keep for backward compat)
        background: {
          DEFAULT: '#09090b',
          subtle: '#0f1117',
          card: '#161b27',
          elevated: '#1e2536',
          hover: '#242c3d',
        },
        // Border system — almost invisible
        border: {
          DEFAULT: 'rgba(255,255,255,0.07)',
          subtle: 'rgba(255,255,255,0.04)',
          strong: 'rgba(255,255,255,0.12)',
          accent: 'rgba(245,158,11,0.4)',
        },
        // Chess board colors — warm wood tones
        board: {
          dark: '#3d2b1f',
          light: '#f0d9b5',
          frame: '#1c0f05',
          highlight: 'rgba(245, 158, 11, 0.45)',
          check: 'rgba(239, 68, 68, 0.60)',
          hint: 'rgba(16, 185, 129, 0.40)',
        },
        // Keep brand for InsightsView backward compat
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
      },
      fontFamily: {
        sans: [
          'Inter var',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      letterSpacing: {
        tightest: '-0.04em',
        tighter: '-0.03em',
      },
      animation: {
        'pulse-subtle': 'pulse 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-out forwards',
        'slide-up': 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'breath': 'breathe 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        breathe: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(245, 158, 11, 0)' },
          '50%': { boxShadow: '0 0 16px 4px rgba(245, 158, 11, 0.15)' },
        },
      },
      boxShadow: {
        'amber-glow': '0 0 20px rgba(245,158,11,0.15), 0 0 60px rgba(245,158,11,0.06)',
        'board-glow': '0 0 80px rgba(160,90,20,0.10), 0 0 160px rgba(160,90,20,0.05)',
        'card': '0 1px 2px rgba(0,0,0,0.4)',
      },
    },
  },
  plugins: [],
};
