import type { AccentId, Settings } from './types'

/** Accent colours from the design: [id, label, light, dark]. */
export const ACCENTS: [AccentId, string, string, string][] = [
  ['blue', 'Blue', '#2F5BD3', '#7B97F5'],
  ['graphite', 'Graphite', '#22211F', '#ECEBE8'],
  ['teal', 'Teal', '#0F7B6C', '#3FB8A6'],
  ['rust', 'Rust', '#B4441E', '#F08A62'],
  ['violet', 'Violet', '#6D4BC4', '#A98BF0'],
]

export function accentColor(id: AccentId, dark: boolean): string {
  const a = ACCENTS.find((x) => x[0] === id) ?? ACCENTS[0]
  return dark ? a[3] : a[2]
}

/** Theme previews used by Settings and the setup flow: sidebar, page, ink, line. */
export const THEME_PREVIEWS = [
  { id: 'light', label: 'Light', side: '#F7F6F3', main: '#FFFFFF', ink: '#22211F', line: '#E3E1DC' },
  { id: 'dark', label: 'Dark', side: '#202020', main: '#191918', ink: '#ECEBE8', line: '#383836' },
  { id: 'system', label: 'Match system', side: '#F7F6F3', main: '#191918', ink: '#9B9A96', line: '#C9C6BF' },
] as const

const NOTE_FONTS = {
  sans: "'Inter Variable', Inter, system-ui, sans-serif",
  serif: "'Iowan Old Style', 'Charter', Georgia, 'Times New Roman', serif",
  mono: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace",
}
const NOTE_WIDTHS = { narrow: '600px', wide: '720px', full: 'none' }
const ZOOM = { small: '0.9', default: '1', large: '1.12' }

/** Put the appearance settings onto <html> as data attributes and CSS variables. */
export function applyAppearance(a: Settings['appearance'], systemDark: boolean): boolean {
  const dark = a.theme === 'dark' || (a.theme === 'system' && systemDark)
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  const accent = accentColor(a.accent, dark)
  root.style.setProperty('--accent', accent)
  // Text on an accent fill: graphite turns near-white in dark mode, so flip the ink.
  const onAccent = dark ? '#191918' : '#FFFFFF'
  root.style.setProperty('--on-accent', onAccent)
  root.style.setProperty('--note-font', NOTE_FONTS[a.noteFont] ?? NOTE_FONTS.sans)
  root.style.setProperty('--note-width', NOTE_WIDTHS[a.noteWidth] ?? NOTE_WIDTHS.wide)
  root.style.setProperty('--ui-zoom', ZOOM[a.interfaceSize] ?? '1')
  root.style.colorScheme = dark ? 'dark' : 'light'
  return dark
}
