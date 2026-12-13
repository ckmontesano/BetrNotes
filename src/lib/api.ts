// The one place the UI talks to the Rust core. Outside Tauri (a plain browser
// running `pnpm dev`), an in-memory mock stands in so the UI can be previewed.

import type { AppInfo, NewNote, NoteFile, NoteMeta, SearchHit, Settings } from './types'

export interface Backend {
  getAppInfo(): Promise<AppInfo>
  saveSettings(settings: Settings): Promise<AppInfo>
  ensureNotesFolder(starterNote: boolean): Promise<string | null>
  listNotes(): Promise<NoteMeta[]>
  readNote(path: string): Promise<NoteFile>
  writeNote(path: string, content: string): Promise<number>
  createNote(note: NewNote): Promise<string>
  renameNote(path: string, newTitle: string): Promise<string>
  deleteNote(path: string): Promise<void>
  searchNotes(query: string, limit?: number): Promise<SearchHit[]>
  countMarkdown(folder: string): Promise<number>
  displayPath(path: string): Promise<string>
  saveAttachment(notePath: string, fileName: string, bytes: Uint8Array): Promise<string>
  copyAttachment(notePath: string, source: string): Promise<string>
  revealNote(path: string): Promise<void>
  setMenuShortcuts(keys: Record<string, string>): Promise<void>
  print(): Promise<void>
  pickFolder(title: string): Promise<string | null>
  pickImage(): Promise<string | null>
  openUrl(url: string): Promise<void>
  /** URL the webview can load an image from, for an absolute path. */
  fileUrl(absPath: string): string
  onNotesChanged(cb: (paths: string[]) => void): Promise<() => void>
  onMenu(cb: (id: string) => void): Promise<() => void>
}

export const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

async function tauriBackend(): Promise<Backend> {
  const { invoke, convertFileSrc } = await import('@tauri-apps/api/core')
  const { listen } = await import('@tauri-apps/api/event')
  const dialog = await import('@tauri-apps/plugin-dialog')
  const opener = await import('@tauri-apps/plugin-opener')
  const isMac = navigator.userAgent.includes('Mac')

  return {
    getAppInfo: () => invoke('get_app_info'),
    saveSettings: (settings) => invoke('save_settings', { settings }),
    ensureNotesFolder: (starterNote) => invoke('ensure_notes_folder', { starterNote }),
    listNotes: () => invoke('list_notes'),
    readNote: (path) => invoke('read_note', { path }),
    writeNote: (path, content) => invoke('write_note', { path, content }),
    createNote: (note) => invoke('create_note', { note }),
    renameNote: (path, newTitle) => invoke('rename_note', { path, newTitle }),
    deleteNote: (path) => invoke('delete_note', { path }),
    searchNotes: (query, limit) => invoke('search_notes', { query, limit }),
    countMarkdown: (folder) => invoke('count_markdown', { folder }),
    displayPath: (path) => invoke('display_path', { path }),
    saveAttachment: (notePath, fileName, bytes) =>
      invoke('save_attachment', bytes, {
        headers: { 'x-note-path': encodeURIComponent(notePath), 'x-file-name': encodeURIComponent(fileName) },
      }),
    copyAttachment: (notePath, source) => invoke('copy_attachment', { notePath, source }),
    revealNote: (path) => invoke('reveal_note', { path }),
    setMenuShortcuts: (keys) => invoke('set_menu_shortcuts', { keys }),
    // WKWebView ignores window.print(); the native call works there.
    print: async () => (isMac ? invoke('print_window') : window.print()),
    pickFolder: async (title) => {
      const r = await dialog.open({ directory: true, multiple: false, title })
      return typeof r === 'string' ? r : null
    },
    pickImage: async () => {
      const r = await dialog.open({
        multiple: false,
        title: 'Insert image',
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
      })
      return typeof r === 'string' ? r : null
    },
    openUrl: (url) => opener.openUrl(url),
    fileUrl: (abs) => convertFileSrc(abs),
    onNotesChanged: (cb) => listen<{ paths: string[] }>('notes-changed', (e) => cb(e.payload.paths)),
    onMenu: (cb) => listen<string>('menu', (e) => cb(e.payload)),
  }
}

let backend: Backend | null = null

export async function getBackend(): Promise<Backend> {
  if (!backend) {
    backend = inTauri ? await tauriBackend() : (await import('./mock')).mockBackend()
  }
  return backend
}

/** Set once at startup by `initBackend`; components use this directly. */
export let api: Backend

export async function initBackend(): Promise<Backend> {
  api = await getBackend()
  return api
}
