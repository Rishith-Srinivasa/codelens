/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        editorial: {
          paper: '#F8F7F4',
          surface: '#FFFFFF',
          stone: '#F1EFEA',
          ink: '#1E293B',
          muted: '#64748B',
          slate: '#475569',
          border: '#E2E8F0',
          darkBg: '#121417',
          darkSurface: '#1A1D21',
          darkElevated: '#22262C',
          darkText: '#E2E8F0',
          darkMuted: '#94A3B8',
          darkBorder: '#2D3139',
        },
        accent: {
          sand: '#FEF3C7',
          sandText: '#92400E',
          sage: '#DCFCE7',
          sageText: '#166534',
          terracotta: '#B91C1C',
          terracottaBg: '#FEF2F2',
          ochre: '#B45309',
          ochreBg: '#FFFBEB',
          olive: '#4D7C0F',
          oliveBg: '#F7FEE7',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        flat: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
        card: '0 1px 3px 0 rgba(15, 23, 42, 0.05)',
      },
    },
  },
  plugins: [],
};

