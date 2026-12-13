// Browser-preview backend: notes live in localStorage. Only used outside Tauri.

import type { Backend } from './api'
import { defaultSettings, type AppInfo, type NoteMeta, type SearchHit, type Settings } from './types'

const KEY = 'betrnotes-mock-v1'
const DAY = 86_400_000

interface Store {
  settings: Settings | null
  files: Record<string, { content: string; modified: number }>
}

const Q1 = `Three things matter this quarter: ship the **desktop beta**, get sync working with plain folders, and keep every note readable in any editor. Full context lives in [Product roadmap](Product%20roadmap.md).

## Goals

- Open any folder of \`.md\` files without importing
- Tabs, favorites and recents that survive a restart
- Print-ready output with *no* app chrome

## Launch checklist

- [x] File watcher for ~/Documents/BetrNotes
- [x] Keyboard shortcuts for tabs
- [ ] Note picker search ranking

> Files first, app second. If BetrNotes disappears, the notes should still make sense.

\`\`\`
~/Documents/BetrNotes/
├── Planning/Q1 planning.md
├── Reading list.md
└── Meeting notes — Dec 12.md
\`\`\`
`

function seed(): Store {
  const now = Date.now()
  const f = (content: string, ago: number) => ({ content, modified: now - ago })
  return {
    settings: null,
    files: {
      'Planning/Q1 planning.md': f(Q1, 60_000),
      'Meetings/Meeting notes — Dec 12.md': f('Attendees: design, eng.\n\n- Agreed on tabs + ⌘T picker\n- Print without app chrome\n', 3_600_000),
      'Reading list.md': f('- [ ] The Pragmatic Programmer\n- [x] A Philosophy of Software Design\n', 3 * 3_600_000),
      'Travel/Trip to Lisbon.md': f('Pastel de nata at Manteigaria. Tram 28 early.\n', 4 * DAY),
      'Garden log.md': f('Tomatoes planted in bed 2.\n', 6 * DAY),
      'Planning/Product roadmap.md': f('## Now\n\nDesktop beta.\n\n## Next\n\nSync with plain folders.\n', 9 * DAY),
      'Journal/Weekly review.md': f('What went well, what did not, what is next.\n', 10 * DAY),
      'Meetings/Meeting notes — Dec 5.md': f('Roadmap review.\n', 12 * DAY),
      'Projects/Home server setup.md': f('TrueNAS pools and backups.\n', 16 * DAY),
      'Recipe ideas.md': f('Shakshuka, dal, focaccia.\n', 19 * DAY),
    },
  }
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* fall through to seed */
  }
  return seed()
}

export function mockBackend(): Backend {
  const store = load()
  const persist = () => localStorage.setItem(KEY, JSON.stringify(store))
  const listeners: ((paths: string[]) => void)[] = []
  const root = '/Users/you/Documents/BetrNotes'

  const meta = (path: string): NoteMeta => {
    const file = store.files[path]
    const name = path.split('/').pop()!
    return {
      path,
      title: name.replace(/\.md$/i, ''),
      folder: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '',
      modified: file.modified,
      size: file.content.length,
    }
  }
  const list = () => Object.keys(store.files).map(meta).sort((a, b) => b.modified - a.modified)
  const info = (): AppInfo => ({
    settings: store.settings ?? defaultSettings(),
    settingsExists: !!store.settings,
    settingsPath: '~/Documents/BetrNotes/.settings.json',
    notesRoot: root,
    defaultNotesFolder: '~/Documents/BetrNotes',
    platform: navigator.userAgent.includes('Mac') ? 'macos' : navigator.userAgent.includes('Win') ? 'windows' : 'linux',
    version: '0.1.0',
  })
  const sanitize = (t: string) => t.replace(/[/\\:*?"<>|]/g, '-').trim().replace(/^\.+/, '') || 'Untitled'
  const unique = (folder: string, stem: string) => {
    const pre = folder ? folder + '/' : ''
    let p = `${pre}${stem}.md`
    for (let n = 2; store.files[p]; n++) p = `${pre}${stem} ${n}.md`
    return p
  }

  return {
    getAppInfo: async () => info(),
    saveSettings: async (s) => {
      store.settings = structuredClone(s)
      persist()
      return info()
    },
    ensureNotesFolder: async (starter) => {
      if (!starter || store.files['Getting started.md']) return null
      store.files['Getting started.md'] = { content: 'Every note is a plain Markdown file.\n\n- [ ] Star a note\n', modified: Date.now() }
      persist()
      return 'Getting started.md'
    },
    listNotes: async () => list(),
    readNote: async (path) => {
      const f = store.files[path]
      if (!f) throw new Error(`No such note: ${path}`)
      return { ...f }
    },
    writeNote: async (path, content) => {
      const modified = Date.now()
      store.files[path] = { content, modified }
      persist()
      return modified
    },
    createNote: async (n) => {
      let stem = sanitize(n.title || 'Untitled')
      if (n.datePrefix) stem = `${n.datePrefix} ${stem}`
      const p = unique(n.folder ?? '', stem)
      store.files[p] = { content: n.content ?? '', modified: Date.now() }
      persist()
      return p
    },
    renameNote: async (path, title) => {
      const folder = meta(path).folder
      const next = `${folder ? folder + '/' : ''}${sanitize(title)}.md`
      if (next === path) return path
      if (store.files[next]) throw new Error(`A note named “${sanitize(title)}” already exists in this folder.`)
      store.files[next] = store.files[path]
      delete store.files[path]
      persist()
      return next
    },
    deleteNote: async (path) => {
      delete store.files[path]
      persist()
    },
    searchNotes: async (query, limit = 200): Promise<SearchHit[]> => {
      const q = query.trim().toLowerCase()
      const all = list()
      if (!q) return all.slice(0, limit).map((n) => ({ ...n, score: 0, snippet: null }))
      const tokens = q.split(/\s+/)
      const hits: SearchHit[] = []
      for (const n of all) {
        const t = n.title.toLowerCase()
        const body = store.files[n.path].content
        let score = t === q ? 1000 : t.startsWith(q) ? 700 : t.includes(q) ? 400 : tokens.every((k) => t.includes(k)) ? 250 : 0
        let snippet: string | null = null
        if (!score && tokens.every((k) => n.path.toLowerCase().includes(k))) score = 150
        if (!score) {
          const lower = body.toLowerCase()
          if (!tokens.every((k) => lower.includes(k) || n.path.toLowerCase().includes(k))) continue
          score = 50
          const i = lower.indexOf(tokens[0])
          const line = body.slice(body.lastIndexOf('\n', i) + 1, (body.indexOf('\n', i) + 1 || body.length + 1) - 1)
          snippet = line
            .replace(/^[#>\-* ]+/, '')
            .replace(/\[[ xX]\]\s*/, '')
            .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/[*_`~]/g, '')
            .slice(0, 120)
        }
        hits.push({ ...n, score: score + 40 * 0.5 ** ((Date.now() - n.modified) / DAY / 7), snippet })
      }
      return hits.sort((a, b) => b.score - a.score).slice(0, limit)
    },
    countMarkdown: async () => 31,
    displayPath: async (p) => p.replace(/^\/Users\/[^/]+/, '~'),
    saveAttachment: async (_n, name) => `_attachments/${encodeURIComponent(name)}`,
    copyAttachment: async (_n, src) => `_attachments/${encodeURIComponent(src.split('/').pop() ?? 'image.png')}`,
    revealNote: async () => {},
    setMenuShortcuts: async () => {},
    print: async () => window.print(),
    pickFolder: async () => '/Users/you/Dropbox/Notes',
    pickImage: async () => null,
    openUrl: async (url) => void window.open(url, '_blank'),
    fileUrl: (abs) => abs,
    onNotesChanged: async (cb) => {
      listeners.push(cb)
      return () => listeners.splice(listeners.indexOf(cb), 1)
    },
    onMenu: async () => () => {},
  }
}
