export type Theme = 'light' | 'dark' | 'system'
export type AccentId = 'blue' | 'graphite' | 'teal' | 'rust' | 'violet'
export type ViewMode = 'rich' | 'markdown'

export interface Settings {
  version: number
  notesFolder: string
  appearance: {
    theme: Theme
    accent: AccentId
    interfaceSize: 'small' | 'default' | 'large'
    noteFont: 'sans' | 'serif' | 'mono'
    noteWidth: 'narrow' | 'wide' | 'full'
  }
  editor: {
    defaultView: ViewMode
    markdownShortcuts: boolean
    spellcheck: boolean
    smartQuotes: boolean
    showWordCount: boolean
  }
  files: {
    newNoteName: 'title' | 'dateTitle'
    attachmentsFolder: string
    recentsCount: number
    watchChanges: boolean
    deleteToTrash: boolean
    showHidden: boolean
  }
  printing: {
    paper: 'letter' | 'a4'
    pathAndDate: boolean
    pageNumbers: boolean
    linkAddresses: boolean
  }
  /** Overrides of default shortcuts: action id -> keys like `Mod+Shift+L`. */
  shortcuts: Record<string, string>
  updates: { autoCheck: boolean }
  session: {
    reopenTabs: boolean
    favorites: string[]
    recents: string[]
    openTabs: (string | null)[]
    activeTab: number
    sidebarCollapsed: boolean
  }
  onboarding: { completed: boolean; starterNote: boolean }
  [extra: string]: unknown
}

export interface AppInfo {
  settings: Settings
  settingsExists: boolean
  settingsPath: string
  notesRoot: string
  defaultNotesFolder: string
  platform: 'macos' | 'windows' | 'linux'
  version: string
}

export interface NoteMeta {
  path: string
  title: string
  folder: string
  modified: number
  size: number
}

export interface NoteFile {
  content: string
  modified: number
}

export interface SearchHit extends NoteMeta {
  score: number
  snippet: string | null
}

export interface NewNote {
  folder?: string
  title?: string
  datePrefix?: string | null
  content?: string
}

export function defaultSettings(notesFolder = '~/Documents/BetrNotes'): Settings {
  return {
    version: 1,
    notesFolder,
    appearance: { theme: 'system', accent: 'blue', interfaceSize: 'default', noteFont: 'sans', noteWidth: 'wide' },
    editor: { defaultView: 'rich', markdownShortcuts: true, spellcheck: true, smartQuotes: false, showWordCount: true },
    files: {
      newNoteName: 'title',
      attachmentsFolder: '_attachments',
      recentsCount: 10,
      watchChanges: true,
      deleteToTrash: true,
      showHidden: false,
    },
    printing: { paper: 'letter', pathAndDate: true, pageNumbers: true, linkAddresses: true },
    shortcuts: {},
    updates: { autoCheck: true },
    session: { reopenTabs: true, favorites: [], recents: [], openTabs: [], activeTab: 0, sidebarCollapsed: false },
    onboarding: { completed: false, starterNote: false },
  }
}
