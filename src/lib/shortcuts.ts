// Keyboard shortcuts. Keys are written platform-neutrally, e.g. `Mod+Shift+L`:
// `Mod` is ⌘ on macOS and Ctrl elsewhere; `Ctrl` is the Control key everywhere.

export type ShortcutGroup = 'app' | 'format'

export interface ShortcutDef {
  id: string
  label: string
  group: ShortcutGroup
  keys: string
}

export const SHORTCUTS: ShortcutDef[] = [
  { id: 'newNote', label: 'New note', group: 'app', keys: 'Mod+N' },
  { id: 'newTab', label: 'New tab with note picker', group: 'app', keys: 'Mod+T' },
  { id: 'closeTab', label: 'Close tab', group: 'app', keys: 'Mod+W' },
  { id: 'nextTab', label: 'Next tab', group: 'app', keys: 'Ctrl+Tab' },
  { id: 'prevTab', label: 'Previous tab', group: 'app', keys: 'Ctrl+Shift+Tab' },
  { id: 'toggleSidebar', label: 'Collapse sidebar', group: 'app', keys: 'Mod+\\' },
  { id: 'toggleView', label: 'Switch Rich / Markdown', group: 'app', keys: 'Mod+Shift+M' },
  { id: 'toggleFavorite', label: 'Favorite / unfavorite', group: 'app', keys: 'Mod+Shift+D' },
  { id: 'print', label: 'Print', group: 'app', keys: 'Mod+P' },
  { id: 'settings', label: 'Settings', group: 'app', keys: 'Mod+,' },
  { id: 'showShortcuts', label: 'Keyboard shortcuts', group: 'app', keys: 'Mod+/' },
  { id: 'renameNote', label: 'Rename note', group: 'app', keys: '' },
  { id: 'revealNote', label: 'Show note file', group: 'app', keys: '' },
  { id: 'deleteNote', label: 'Delete note', group: 'app', keys: '' },

  { id: 'bold', label: 'Bold', group: 'format', keys: 'Mod+B' },
  { id: 'italic', label: 'Italic', group: 'format', keys: 'Mod+I' },
  { id: 'strike', label: 'Strikethrough', group: 'format', keys: 'Mod+Shift+X' },
  { id: 'link', label: 'Link', group: 'format', keys: 'Mod+K' },
  { id: 'inlineCode', label: 'Inline code', group: 'format', keys: 'Mod+E' },
  { id: 'paragraph', label: 'Paragraph', group: 'format', keys: 'Mod+Alt+0' },
  { id: 'heading1', label: 'Heading 1', group: 'format', keys: 'Mod+Alt+1' },
  { id: 'heading2', label: 'Heading 2', group: 'format', keys: 'Mod+Alt+2' },
  { id: 'heading3', label: 'Heading 3', group: 'format', keys: 'Mod+Alt+3' },
  { id: 'bulletList', label: 'Bulleted list', group: 'format', keys: 'Mod+Shift+8' },
  { id: 'orderedList', label: 'Numbered list', group: 'format', keys: 'Mod+Shift+7' },
  { id: 'taskList', label: 'Checklist', group: 'format', keys: 'Mod+Shift+9' },
  { id: 'toggleAllChecks', label: 'Check / uncheck all', group: 'format', keys: 'Mod+Shift+L' },
  { id: 'quote', label: 'Quote', group: 'format', keys: 'Mod+Shift+B' },
  { id: 'codeBlock', label: 'Code block', group: 'format', keys: 'Mod+Alt+C' },
  { id: 'table', label: 'Table', group: 'format', keys: '' },
  { id: 'image', label: 'Image', group: 'format', keys: '' },
  { id: 'divider', label: 'Divider', group: 'format', keys: '' },
]

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/** Effective keys per action: defaults with the user's overrides on top. */
export function resolveShortcuts(overrides: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const s of SHORTCUTS) out[s.id] = overrides[s.id] ?? s.keys
  return out
}

const MOD_ORDER = ['Mod', 'Ctrl', 'Alt', 'Shift']

/** Physical key → the key name used in shortcut strings. */
function keyName(e: KeyboardEvent): string | null {
  const c = e.code
  if (c.startsWith('Key')) return c.slice(3)
  if (c.startsWith('Digit')) return c.slice(5)
  if (/^F\d{1,2}$/.test(c)) return c
  const named: Record<string, string> = {
    Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'",
    BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
    Tab: 'Tab', Enter: 'Enter', Space: 'Space', Escape: 'Escape', Backspace: 'Backspace',
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  }
  return named[c] ?? null
}

/** The canonical shortcut string for a key event, or null for a lone modifier. */
export function eventToKeys(e: KeyboardEvent): string | null {
  const key = keyName(e)
  if (!key) return null
  const mods: string[] = []
  if (isMac ? e.metaKey : e.ctrlKey) mods.push('Mod')
  if (isMac && e.ctrlKey) mods.push('Ctrl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  return [...mods, key].join('+')
}

/** Normalise a stored shortcut so it compares equal to `eventToKeys` output. */
export function normalizeKeys(keys: string): string {
  if (!keys) return ''
  const parts = keys.split('+')
  // A trailing "+" key splits into empty strings.
  const key = keys.endsWith('++') || keys === '+' ? '+' : parts.pop()!
  let mods = parts.filter(Boolean)
  // Off the Mac, Ctrl and Mod are the same key.
  if (!isMac) mods = mods.map((m) => (m === 'Ctrl' ? 'Mod' : m))
  mods = [...new Set(mods)].sort((a, b) => MOD_ORDER.indexOf(a) - MOD_ORDER.indexOf(b))
  return [...mods, key.length === 1 ? key.toUpperCase() : key].join('+')
}

/** Find the action bound to a key event. */
export function matchAction(e: KeyboardEvent, resolved: Record<string, string>): string | null {
  const pressed = eventToKeys(e)
  if (!pressed) return null
  for (const [id, keys] of Object.entries(resolved)) {
    if (keys && normalizeKeys(keys) === pressed) return id
  }
  return null
}

const MAC_SYMBOLS: Record<string, string> = { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧' }

/** Individual key caps for display, e.g. ["⌘", "⇧", "L"] or ["Ctrl", "Shift", "L"]. */
export function keyCaps(keys: string): string[] {
  if (!keys) return []
  return normalizeKeys(keys)
    .split('+')
    .map((k) => {
      if (isMac) return MAC_SYMBOLS[k] ?? (k === 'Enter' ? '↵' : k)
      return k === 'Mod' ? 'Ctrl' : k
    })
}

/** Compact display form: "⌘⇧L" on macOS, "Ctrl+Shift+L" elsewhere. */
export function formatKeys(keys: string): string {
  const caps = keyCaps(keys)
  return isMac ? caps.join('') : caps.join('+')
}

/** Shortcut string → Tauri menu accelerator. */
export function toAccelerator(keys: string): string {
  if (!keys) return ''
  const map: Record<string, string> = {
    ',': 'Comma', '.': 'Period', '/': 'Slash', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote',
    '[': 'BracketLeft', ']': 'BracketRight', '-': 'Minus', '=': 'Equal', '`': 'Backquote',
  }
  return normalizeKeys(keys)
    .split('+')
    .map((k) => (k === 'Mod' ? 'CmdOrCtrl' : k === 'Ctrl' ? 'Ctrl' : /^\d$/.test(k) ? `Digit${k}` : map[k] ?? k))
    .join('+')
}

/** Shortcuts that also go into the native menus. */
export function menuAccelerators(resolved: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [id, keys] of Object.entries(resolved)) {
    // Ctrl+Tab can't be a menu key equivalent on every platform; the web view handles it.
    if (keys && !/Tab$/.test(keys)) out[id] = toAccelerator(keys)
  }
  return out
}
