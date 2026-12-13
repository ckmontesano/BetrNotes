const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Compact age for the sidebar: now, 5m, 1h, Tue, Dec 8. */
export function shortAge(ms: number, now = Date.now()): string {
  const d = now - ms
  if (d < MIN) return 'now'
  if (d < HOUR) return `${Math.floor(d / MIN)}m`
  if (d < 12 * HOUR || sameDay(new Date(ms), new Date(now))) return `${Math.floor(d / HOUR)}h`
  if (d < 6 * DAY) return new Date(ms).toLocaleDateString(undefined, { weekday: 'short' })
  return monthDay(ms, now)
}

function monthDay(ms: number, now: number) {
  const date = new Date(ms)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (date.getFullYear() !== new Date(now).getFullYear()) opts.year = 'numeric'
  return date.toLocaleDateString(undefined, opts)
}

/** Picker age: now, 1h ago, Tue, Dec 8. */
export function pickerAge(ms: number, now = Date.now()): string {
  const s = shortAge(ms, now)
  return /^\d+[mh]$/.test(s) ? `${s} ago` : s
}

/** Editor meta line: "just now", "2 min ago", "3 hours ago", "Dec 8". */
export function editedAgo(ms: number, now = Date.now()): string {
  const d = now - ms
  if (d < MIN) return 'just now'
  if (d < HOUR) return `${Math.floor(d / MIN)} min ago`
  if (d < DAY) {
    const h = Math.floor(d / HOUR)
    return `${h} hour${h === 1 ? '' : 's'} ago`
  }
  return monthDay(ms, now)
}

export function longDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

/** YYYY-MM-DD in local time, for "Date Title.md" file names. */
export function isoDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Words in a Markdown note, ignoring syntax, links' targets and code fences' markers. */
export function wordCount(md: string): number {
  const text = md
    .replace(/^```.*$/gm, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+\[[ xX]\]\s*/gm, ' ')
    .replace(/[#>*_`~|-]+/g, ' ')
  const m = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)
  return m ? m.length : 0
}

export function basename(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

export function dirname(path: string): string {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i < 0 ? '' : path.slice(0, i)
}

/** Join a relative `/` path onto an absolute folder, normalising `.` and `..`. */
export function joinPath(base: string, rel: string): string {
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  const parts = base.split(/[\\/]/)
  for (const seg of rel.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return parts.join(sep)
}

export function isExternalUrl(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href)
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined
  const d = (...a: A) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...a), ms)
  }
  d.cancel = () => clearTimeout(t)
  return d
}
