const plugin = require('tailwindcss/plugin')
const { hues, inkShades, surfaceUtilities } = require('./tailwind.palette.js')

const token = (name) => `rgb(var(--${name}-rgb) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ['class'],
    content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  safelist: [
    'from-red-600','to-amber-500',
    'from-sky-500','to-indigo-600',
    'from-fuchsia-600','to-violet-700',
    'from-emerald-600','to-teal-400',
    'from-amber-600','to-yellow-400',
    'from-emerald-500','to-lime-400',
    'from-pink-600','to-rose-400',
    'from-sky-500','to-cyan-400',
    'from-violet-600','to-purple-700',
    'from-indigo-600','to-blue-600',
    'from-rose-500','to-fuchsia-500',
    // direction utilities utilisées dynamiquement
    'bg-gradient-to-br','bg-gradient-to-r',
    // Couleurs dynamiques des ballons (Ballon Surprise) — générées via bg-${color}-500
    'bg-red-500','bg-red-600','text-red-400',
    'bg-blue-500','bg-blue-600','text-blue-400',
    'bg-green-500','bg-green-600','text-green-400',
    'bg-yellow-500','bg-yellow-600','text-yellow-400',
    'bg-purple-500','bg-purple-600','text-purple-400',
    'bg-orange-500','bg-orange-600','text-orange-400',
    'bg-pink-500','bg-pink-600','text-pink-400',
    'bg-cyan-500','bg-cyan-600','text-cyan-400',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
  	extend: {
  		screens: {
  			xs: '480px',
  			sm: '640px',
  			md: '768px',
  			lg: '1024px',
  			xl: '1280px',
  			'2xl': '1536px'
  		},
  		fontFamily: {
  			// Identité « Le bistrot » : Source Sans 3 (texte), la lettre d'affiche (titres). `poster` est la même
  			// lettre au corps exact des affiches ; `display` est agrandie pour vivre aux tailles de titre du site.
  			sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
  			display: ['var(--font-display)'],
  			poster: ['var(--font-poster)'],
  		},
  		colors: {
  			// ── Le support courant : papier par défaut, feutre sous `.on-felt` (globals.css) ──
  			paper: token('paper'),
  			sheet: token('sheet'),
  			ink: token('ink'),
  			line: token('line'),
  			pop: token('pop'),
  			focus: token('focus'),
  			action: { DEFAULT: token('action'), strong: token('action-strong') },
  			// ── Les couleurs de la maison, fixes quel que soit le support ──
  			coal: token('coal'),
  			carton: token('carton'),
  			cream: token('cream'),
  			felt: token('felt'),
  			'felt-deep': token('felt-deep'),
  			gold: { DEFAULT: token('gold'), strong: token('gold-strong') },
  			suit: { red: token('suit-red') },
  			chip: { blue: token('chip-blue') },
  			...hues,
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			ring: 'hsl(var(--ring))',
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			input: 'hsl(var(--input))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
  		// `text-emerald-300` et ses sœurs : foncées sur le papier, claires sur le feutre.
  		textColor: inkShades,
  		// Le bistrot cerne ses objets à l'encre : pas d'ombre portée, sauf sous ce qui flotte vraiment.
  		boxShadow: {
  			sm: '0 0 #0000',
  			DEFAULT: '0 0 #0000',
  			md: '0 0 #0000',
  			lg: '0 0 #0000',
  			xl: '0 14px 34px -18px rgb(var(--coal-rgb) / 0.55)',
  			'2xl': '0 22px 48px -20px rgb(var(--coal-rgb) / 0.6)',
  			inner: '0 0 #0000'
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		}
  	}
  },
  plugins: [
    require('tailwindcss-animate'),
    plugin(({ addUtilities }) => addUtilities(surfaceUtilities)),
  ],
}
