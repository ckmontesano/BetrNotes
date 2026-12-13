// Application state and actions. Components read from `app` and call its methods.

import { tick, untrack } from 'svelte'
import { api, initBackend, inTauri } from './api'
import { defaultSettings, type AppInfo, type NoteMeta, type Settings, type ViewMode } from './types'
import { applyAppearance } from './theme'
import { matchAction, menuAccelerators, resolveShortcuts } from './shortcuts'
import { EMPTY_FORMAT, renderMarkdownHTML, type FormatState, type RichEditor } from './editor'
import { insertImageMd, insertLink, markdownActions, markdownTaskStats, type TextEdit } from './mdtext'
import { basename, dirname, isExternalUrl, isoDate, joinPath, longDate } from './util'
import { buildPrintHTML } from './print'

export interface Tab {
  id: string
  /** Note path relative to the notes folder; null for a "New tab" picker. */
  path: string | null
  view: ViewMode
  /** Bumped when a different note opens in this tab (not on rename). */
  epoch: number
  /** Picker tabs: what's typed in the search box. */
  query?: string
}

export interface Doc {
  path: string
  content: string
  /** What's on disk as far as we know. */
  saved: string
  modified: number
  loaded: boolean
  saving: boolean
  error: string | null
  /** Changed on disk while there were unsaved edits here. */
  conflict: boolean
  /** File disappeared from disk. */
  missing: boolean
  /** Bumped when content is replaced from outside the editor (reload). */
  version: number
}

export interface EditorHandle {
  rich?: RichEditor | null
  textarea?: HTMLTextAreaElement | null
  focusTitle?: () => void
}

export type Modal =
  | { kind: 'shortcuts'; customize: boolean }
  | { kind: 'link'; tabId: string; href: string; text: string; hasSelection: boolean }
  | { kind: 'confirm'; title: string; message: string; ok: string; danger: boolean; resolve: (ok: boolean) => void }

export type Screen = 'loading' | 'welcome' | 'main' | 'settings'

const FORMAT_ACTIONS = new Set([
  'undo', 'redo', 'bold', 'italic', 'strike', 'inlineCode', 'link', 'paragraph', 'heading1', 'heading2', 'heading3',
  'bulletList', 'orderedList', 'taskList', 'toggleAllChecks', 'quote', 'codeBlock', 'table', 'image', 'divider',
])

export const REPO_URL = 'https://github.com/ckmontesano/BetrNotes'

let nextTabId = 1
const newTabId = () => `t${nextTabId++}`

class App {
  info = $state<AppInfo | null>(null)
  settings = $state<Settings>(defaultSettings())
  notes = $state<NoteMeta[]>([])
  tabs = $state<Tab[]>([])
  activeId = $state<string | null>(null)
  screen = $state<Screen>('loading')
  docs = $state<Record<string, Doc>>({})
  modal = $state<Modal | null>(null)
  toast = $state<{ text: string; id: number } | null>(null)
  format = $state<FormatState>(EMPTY_FORMAT)
  systemDark = $state(false)
  dark = $state(false)
  /** Set while the shortcut editor is recording keys, so global shortcuts pause. */
  recordingShortcut = $state(false)
  /** Bumped to ask the active picker to focus its search box. */
  pickerFocus = $state(0)
  startupError = $state<string | null>(null)

  shortcuts = $derived(resolveShortcuts(this.settings.shortcuts))
  noteByPath = $derived(new Map(this.notes.map((n) => [n.path, n])))
  activeTab = $derived(this.tabs.find((t) => t.id === this.activeId) ?? null)
  activeDoc = $derived(this.activeTab?.path ? (this.docs[this.activeTab.path] ?? null) : null)
  isMac = $derived(this.info?.platform === 'macos')

  handles = new Map<string, EditorHandle>()
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private settingsTimer: ReturnType<typeof setTimeout> | undefined
  private lastSavedSettings = ''
  private handledAt = new Map<string, number>()
  private ready = false

  // ---------- startup ----------

  async init() {
    try {
      await initBackend()
      const info = await api.getAppInfo()
      this.info = info
      this.settings = info.settings
      this.lastSavedSettings = info.settingsExists ? JSON.stringify(info.settings) : ''
    } catch (e) {
      this.startupError = String(e)
      return
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    this.systemDark = mq.matches
    mq.addEventListener('change', (e) => (this.systemDark = e.matches))

    $effect.root(() => {
      $effect(() => {
        this.dark = applyAppearance(this.settings.appearance, this.systemDark)
      })
      $effect(() => {
        const accels = menuAccelerators(this.shortcuts)
        api.setMenuShortcuts(accels).catch((e) => console.warn('menu shortcuts', e))
      })
      // Persist settings shortly after any change.
      $effect(() => {
        const snapshot = JSON.stringify(this.settings)
        // Nothing is written until setup finishes (or is skipped).
        if (!this.ready || this.screen === 'welcome' || snapshot === this.lastSavedSettings) return
        clearTimeout(this.settingsTimer)
        this.settingsTimer = setTimeout(() => this.persistSettings(), 300)
      })
      // Keep the open tabs in the session so they can reopen on launch.
      $effect(() => {
        const open = this.tabs.map((t) => t.path)
        const idx = Math.max(0, this.tabs.findIndex((t) => t.id === this.activeId))
        untrack(() => {
          if (this.screen === 'loading' || this.screen === 'welcome') return
          const s = this.settings.session
          if (JSON.stringify(s.openTabs) !== JSON.stringify(open)) s.openTabs = open
          if (s.activeTab !== idx) s.activeTab = idx
        })
      })
    })

    window.addEventListener('keydown', (e) => this.onKeydown(e), true)
    api.onMenu((id) => this.onMenu(id))
    api.onNotesChanged((paths) => this.onExternalChange(paths))
    if (inTauri) this.flushOnClose()

    this.ready = true
    if (!this.info.settingsExists || !this.settings.onboarding.completed) {
      this.screen = 'welcome'
    } else {
      await this.enterMain()
    }
  }

  private async flushOnClose() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    const win = getCurrentWindow()
    await win.onCloseRequested(async (event) => {
      event.preventDefault()
      await this.flushAll()
      await this.persistSettings()
      await win.destroy()
    })
  }

  private async persistSettings() {
    clearTimeout(this.settingsTimer)
    const snapshot = JSON.stringify(this.settings)
    if (snapshot === this.lastSavedSettings) return
    const prevRoot = this.info?.notesRoot
    try {
      const info = await api.saveSettings($state.snapshot(this.settings) as Settings)
      this.lastSavedSettings = snapshot
      this.info = { ...info, settings: this.info!.settings }
      if (prevRoot && info.notesRoot !== prevRoot) await this.onNotesFolderChanged()
    } catch (e) {
      this.showToast(`Couldn't save settings: ${e}`)
    }
  }

  /** Finish setup (or skip it): write settings, create the folder, open the app. */
  async completeOnboarding(next: Settings) {
    next.onboarding.completed = true
    this.settings = next
    await this.persistSettings()
    let starter: string | null = null
    try {
      starter = await api.ensureNotesFolder(next.onboarding.starterNote)
    } catch (e) {
      this.showToast(`Couldn't create the notes folder: ${e}`)
    }
    await this.enterMain()
    if (starter) await this.openNote(starter, { inPlace: true })
  }

  async enterMain() {
    await this.refreshNotes()
    this.tabs = []
    this.docs = {}
    const s = this.settings.session
    if (s.reopenTabs && s.openTabs.length) {
      for (const p of s.openTabs) {
        if (p === null || this.noteByPath.has(p)) this.tabs.push({ id: newTabId(), path: p, view: this.settings.editor.defaultView, epoch: 0 })
      }
      // Drop duplicates a hand-edited settings file might contain.
      const seen = new Set<string>()
      this.tabs = this.tabs.filter((t) => !t.path || (!seen.has(t.path) && !!seen.add(t.path)))
    }
    if (!this.tabs.length) this.tabs.push({ id: newTabId(), path: null, view: this.settings.editor.defaultView, epoch: 0 })
    const active = this.tabs[Math.min(s.activeTab, this.tabs.length - 1)]
    this.activeId = active.id
    for (const t of this.tabs) if (t.path) this.loadDoc(t.path)
    this.screen = 'main'
  }

  private async onNotesFolderChanged() {
    await this.flushAll()
    this.settings.session.openTabs = []
    this.settings.session.favorites = []
    this.settings.session.recents = []
    await this.enterMain()
  }

  // ---------- notes ----------

  async refreshNotes() {
    try {
      this.notes = await api.listNotes()
    } catch (e) {
      this.showToast(`Couldn't read the notes folder: ${e}`)
    }
  }

  absPath(rel: string): string {
    return joinPath(this.info?.notesRoot ?? '', rel)
  }

  /** Image src from a note's Markdown → a URL the webview can load. */
  resolveImage(notePath: string, src: string): string {
    if (!src || isExternalUrl(src) || src.startsWith('data:') || src.startsWith('blob:')) return src
    let decoded = src
    try {
      decoded = decodeURI(src)
    } catch {
      /* keep as written */
    }
    const abs = decoded.startsWith('/') ? decoded : joinPath(this.absPath(dirname(notePath) || '.'), decoded)
    return api.fileUrl(abs)
  }

  private async loadDoc(path: string) {
    if (this.docs[path]) return
    this.docs[path] = {
      path, content: '', saved: '', modified: 0, loaded: false, saving: false,
      error: null, conflict: false, missing: false, version: 0,
    }
    try {
      const f = await api.readNote(path)
      const d = this.docs[path]
      if (!d) return
      d.content = f.content
      d.saved = f.content
      d.modified = f.modified
      d.loaded = true
    } catch (e) {
      const d = this.docs[path]
      if (d) {
        d.loaded = true
        d.missing = true
        d.error = String(e)
      }
    }
  }

  /** Called by editors on every change. */
  edit(path: string, content: string) {
    const d = this.docs[path]
    if (!d || d.content === content) return
    d.content = content
    clearTimeout(this.saveTimers.get(path))
    this.saveTimers.set(path, setTimeout(() => this.flush(path), 500))
  }

  async flush(path: string) {
    clearTimeout(this.saveTimers.get(path))
    this.saveTimers.delete(path)
    const d = this.docs[path]
    if (!d || !d.loaded || d.conflict || d.content === d.saved) return
    const content = d.content
    d.saving = true
    try {
      const modified = await api.writeNote(path, content)
      d.saved = content
      d.modified = modified
      d.error = null
      d.missing = false
      const i = this.notes.findIndex((n) => n.path === path)
      if (i >= 0) {
        const n = { ...this.notes[i], modified, size: content.length }
        this.notes = [n, ...this.notes.slice(0, i), ...this.notes.slice(i + 1)]
      } else {
        await this.refreshNotes()
      }
    } catch (e) {
      d.error = `Not saved: ${e}`
    } finally {
      d.saving = false
    }
    // More typing may have happened while the write was in flight.
    if (d.content !== d.saved && !d.conflict) this.edit(path, d.content)
  }

  async flushAll() {
    await Promise.all(Object.keys(this.docs).map((p) => this.flush(p)))
  }

  private async onExternalChange(paths: string[]) {
    await this.refreshNotes()
    for (const d of Object.values(this.docs)) {
      const touched = paths.some((p) => p === d.path || d.path.startsWith(p + '/'))
      if (!touched || !d.loaded) continue
      if (!this.noteByPath.has(d.path)) {
        d.missing = true
        continue
      }
      try {
        const f = await api.readNote(d.path)
        d.missing = false
        if (f.content === d.saved) continue
        if (d.content === d.saved) {
          d.content = d.saved = f.content
          d.modified = f.modified
          d.version++
        } else {
          d.conflict = true
        }
      } catch {
        d.missing = true
      }
    }
  }

  async reloadFromDisk(path: string) {
    const d = this.docs[path]
    if (!d) return
    const f = await api.readNote(path)
    d.content = d.saved = f.content
    d.modified = f.modified
    d.conflict = false
    d.missing = false
    d.version++
  }

  async keepMine(path: string) {
    const d = this.docs[path]
    if (!d) return
    d.conflict = false
    d.saved = '\u0000' // force a write of the in-app version
    await this.flush(path)
  }

  // ---------- tabs ----------

  activate(id: string) {
    const prev = this.activeTab
    if (prev?.path) this.flush(prev.path)
    this.activeId = id
    const t = this.activeTab
    if (t?.path) this.addRecent(t.path)
    else this.pickerFocus++
  }

  newTab() {
    const tab: Tab = { id: newTabId(), path: null, view: this.settings.editor.defaultView, epoch: 0 }
    const i = this.tabs.findIndex((t) => t.id === this.activeId)
    this.tabs.splice(i + 1, 0, tab)
    this.activate(tab.id)
  }

  /** Open a note. `inPlace` replaces the active picker tab; `newTab` always adds one. */
  async openNote(path: string, opts: { inPlace?: boolean; newTab?: boolean } = {}) {
    const existing = this.tabs.find((t) => t.path === path)
    const active = this.activeTab
    if (existing) {
      if (opts.inPlace && active && active.path === null && active.id !== existing.id) {
        this.tabs = this.tabs.filter((t) => t.id !== active.id)
      }
      this.activate(existing.id)
      return
    }
    this.loadDoc(path)
    if (!opts.newTab && active && (opts.inPlace || active.path === null)) {
      if (active.path) this.flush(active.path)
      active.path = path
      active.epoch++
      active.view = this.settings.editor.defaultView
      this.addRecent(path)
      this.pruneDocs()
      return
    }
    const tab: Tab = { id: newTabId(), path, view: this.settings.editor.defaultView, epoch: 0 }
    const i = this.tabs.findIndex((t) => t.id === this.activeId)
    this.tabs.splice(i + 1, 0, tab)
    this.activate(tab.id)
  }

  async closeTab(id = this.activeId) {
    const i = this.tabs.findIndex((t) => t.id === id)
    if (i < 0) return
    const tab = this.tabs[i]
    if (tab.path) await this.flush(tab.path)
    this.tabs.splice(i, 1)
    this.handles.delete(tab.id)
    if (!this.tabs.length) {
      this.tabs.push({ id: newTabId(), path: null, view: this.settings.editor.defaultView, epoch: 0 })
    }
    if (this.activeId === id) this.activate(this.tabs[Math.min(i, this.tabs.length - 1)].id)
    this.pruneDocs()
  }

  private pruneDocs() {
    const open = new Set(this.tabs.map((t) => t.path))
    for (const p of Object.keys(this.docs)) {
      if (!open.has(p) && this.docs[p].content === this.docs[p].saved) delete this.docs[p]
    }
  }

  cycleTab(dir: 1 | -1) {
    if (this.tabs.length < 2) return
    const i = this.tabs.findIndex((t) => t.id === this.activeId)
    this.activate(this.tabs[(i + dir + this.tabs.length) % this.tabs.length].id)
  }

  setPickerQuery(tabId: string, query: string) {
    const t = this.tabs.find((x) => x.id === tabId)
    if (t) t.query = query
  }

  setView(tabId: string, view: ViewMode) {
    const t = this.tabs.find((x) => x.id === tabId)
    if (t) t.view = view
  }

  // ---------- note actions ----------

  async newNote(title = '') {
    try {
      const datePrefix = this.settings.files.newNoteName === 'dateTitle' ? isoDate() : null
      const path = await api.createNote({ title: title || 'Untitled', datePrefix })
      await this.refreshNotes()
      await this.openNote(path, { inPlace: this.activeTab?.path === null })
      await tick()
      // A new untitled note starts with its title selected, ready to type over.
      if (!title) this.handles.get(this.activeId!)?.focusTitle?.()
      else this.handles.get(this.activeId!)?.rich?.focus()
    } catch (e) {
      this.showToast(`Couldn't create a note: ${e}`)
    }
  }

  async renameNote(path: string, title: string): Promise<boolean> {
    const clean = title.trim()
    const note = this.noteByPath.get(path)
    if (!clean || (note && note.title === clean)) return false
    await this.flush(path)
    try {
      const next = await api.renameNote(path, clean)
      if (next === path) return true
      const d = this.docs[path]
      if (d) {
        d.path = next
        this.docs[next] = d
        delete this.docs[path]
      }
      for (const t of this.tabs) if (t.path === path) t.path = next
      const s = this.settings.session
      s.favorites = s.favorites.map((p) => (p === path ? next : p))
      s.recents = s.recents.map((p) => (p === path ? next : p))
      await this.refreshNotes()
      return true
    } catch (e) {
      this.showToast(String(e))
      return false
    }
  }

  async deleteNote(path: string) {
    const title = this.noteByPath.get(path)?.title ?? basename(path)
    const toTrash = this.settings.files.deleteToTrash
    const where = this.info?.platform === 'windows' ? 'Recycle Bin' : 'Trash'
    const ok = await this.confirm({
      title: `Delete “${title}”?`,
      message: toTrash
        ? `The file moves to the ${where}, so you can restore it from there.`
        : 'The file is deleted right away. This can’t be undone.',
      ok: toTrash ? `Move to ${where}` : 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      clearTimeout(this.saveTimers.get(path))
      await api.deleteNote(path)
      for (const t of this.tabs.filter((t) => t.path === path)) await this.closeTab(t.id)
      delete this.docs[path]
      const s = this.settings.session
      s.favorites = s.favorites.filter((p) => p !== path)
      s.recents = s.recents.filter((p) => p !== path)
      await this.refreshNotes()
      this.showToast(toTrash ? `Moved “${title}” to the ${where}` : `Deleted “${title}”`)
    } catch (e) {
      this.showToast(`Couldn't delete: ${e}`)
    }
  }

  isFavorite(path: string) {
    return this.settings.session.favorites.includes(path)
  }

  toggleFavorite(path: string) {
    const s = this.settings.session
    s.favorites = this.isFavorite(path) ? s.favorites.filter((p) => p !== path) : [...s.favorites, path]
  }

  addRecent(path: string) {
    const s = this.settings.session
    if (s.recents[0] === path) return
    s.recents = [path, ...s.recents.filter((p) => p !== path)].slice(0, 50)
  }

  async recreateMissing(path: string) {
    const d = this.docs[path]
    if (!d) return
    d.missing = false
    d.saved = '\u0000'
    await this.flush(path)
  }

  /** Follow a link from a note: other notes open in a tab, web links in the browser. */
  async followLink(fromPath: string, href: string) {
    if (!href) return
    if (isExternalUrl(href)) {
      await api.openUrl(href)
      return
    }
    let target = href.split('#')[0]
    try {
      target = decodeURI(target)
    } catch {
      /* keep */
    }
    const rel = joinPath(dirname(fromPath), target).replace(/^\//, '')
    if (this.noteByPath.has(rel)) await this.openNote(rel, { newTab: true })
    else this.showToast(`No note at ${rel}`)
  }

  // ---------- printing ----------

  async print() {
    const tab = this.activeTab
    const doc = this.activeDoc
    if (!tab?.path || !doc) {
      this.showToast('Open a note to print it')
      return
    }
    const note = this.noteByPath.get(tab.path)
    const path = tab.path
    const body = await renderMarkdownHTML(doc.content, (src) => this.resolveImage(path, src))
    buildPrintHTML({
      title: note?.title ?? basename(path).replace(/\.md$/i, ''),
      meta: this.settings.printing.pathAndDate ? `Edited ${longDate(doc.modified || Date.now())} · ${path}` : null,
      body,
      paper: this.settings.printing.paper,
      pageNumbers: this.settings.printing.pageNumbers,
      linkAddresses: this.settings.printing.linkAddresses,
    })
    await tick()
    try {
      await api.print()
    } catch (e) {
      this.showToast(`Couldn't print: ${e}`)
    }
  }

  // ---------- editor commands ----------

  async runFormat(action: string) {
    const tab = this.activeTab
    if (!tab?.path) return
    const h = this.handles.get(tab.id)
    if (action === 'link') return this.openLinkDialog(tab.id)
    if (action === 'image') return this.insertImage(tab.id)
    if (tab.view === 'rich') {
      h?.rich?.run(action)
      return
    }
    const ta = h?.textarea
    if (!ta) return
    if (action === 'undo' || action === 'redo') {
      ta.focus()
      document.execCommand(action)
      return
    }
    const fn = markdownActions[action]
    if (fn) this.applyTextEdit(ta, fn(ta.value, ta.selectionStart, ta.selectionEnd))
  }

  private applyTextEdit(ta: HTMLTextAreaElement, edit: TextEdit) {
    ta.focus()
    // Replace via execCommand so the change lands in the textarea's undo stack.
    ta.select()
    if (!document.execCommand('insertText', false, edit.text)) {
      ta.value = edit.text
      ta.dispatchEvent(new Event('input', { bubbles: true }))
    }
    ta.setSelectionRange(edit.selStart, edit.selEnd)
  }

  markdownFormat(text: string): Pick<FormatState, 'hasTasks' | 'allChecked'> {
    return markdownTaskStats(text)
  }

  openLinkDialog(tabId: string) {
    const tab = this.tabs.find((t) => t.id === tabId)
    const h = this.handles.get(tabId)
    if (!tab) return
    let text = ''
    if (tab.view === 'rich') text = h?.rich?.selectedText() ?? ''
    else if (h?.textarea) text = h.textarea.value.slice(h.textarea.selectionStart, h.textarea.selectionEnd)
    const href = tab.view === 'rich' ? (this.format.link ?? '') : ''
    this.modal = { kind: 'link', tabId, href, text, hasSelection: !!text }
  }

  applyLink(tabId: string, href: string, text: string) {
    const tab = this.tabs.find((t) => t.id === tabId)
    const h = this.handles.get(tabId)
    this.modal = null
    if (!tab || !h) return
    const target = href.trim()
    if (tab.view === 'rich') {
      if (!target) h.rich?.removeLink()
      else h.rich?.setLink(target, text || undefined)
      h.rich?.focus()
    } else if (h.textarea && target) {
      const ta = h.textarea
      this.applyTextEdit(ta, insertLink(ta.value, ta.selectionStart, ta.selectionEnd, target, text))
    }
  }

  async insertImage(tabId: string) {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab?.path) return
    const src = await api.pickImage()
    if (!src) return
    try {
      const link = await api.copyAttachment(tab.path, src)
      const alt = basename(src).replace(/\.[^.]+$/, '')
      const h = this.handles.get(tabId)
      if (tab.view === 'rich') h?.rich?.insertImage(link, alt)
      else if (h?.textarea) this.applyTextEdit(h.textarea, insertImageMd(h.textarea.value, h.textarea.selectionStart, link, alt))
    } catch (e) {
      this.showToast(`Couldn't add the image: ${e}`)
    }
  }

  async saveImage(path: string, file: File): Promise<string | null> {
    try {
      const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png'
      const name = file.name && file.name !== 'image.png' ? file.name : `Pasted image ${isoDate()}.${ext}`
      return await api.saveAttachment(path, name, new Uint8Array(await file.arrayBuffer()))
    } catch (e) {
      this.showToast(`Couldn't save the image: ${e}`)
      return null
    }
  }

  // ---------- shortcuts & menus ----------

  private onKeydown(e: KeyboardEvent) {
    if (this.recordingShortcut || this.screen === 'loading' || this.screen === 'welcome') return
    if (e.key === 'Escape' && this.modal) {
      this.closeModal()
      e.preventDefault()
      return
    }
    const action = matchAction(e, this.shortcuts)
    if (!action) return
    if (this.modal && action !== 'showShortcuts') return
    if (FORMAT_ACTIONS.has(action)) {
      // Formatting only applies while typing in a note.
      const target = e.target as HTMLElement
      if (!target.closest?.('.note-prose, .md-source')) return
    }
    e.preventDefault()
    e.stopPropagation()
    this.handledAt.set(action, performance.now())
    this.run(action)
  }

  private onMenu(id: string) {
    // The same key press can arrive both as a key event and as a menu event.
    const at = this.handledAt.get(id)
    if (at !== undefined && performance.now() - at < 400) return
    this.run(id)
  }

  run(action: string) {
    const path = this.activeTab?.path ?? null
    if (FORMAT_ACTIONS.has(action)) {
      if (this.screen === 'main') this.runFormat(action)
      return
    }
    switch (action) {
      case 'newNote': {
        if (this.screen !== 'main') this.screen = 'main'
        // In a picker, ⌘N creates a note titled with what's typed in the search box.
        const q = this.activeTab?.path === null ? (this.activeTab.query ?? '').trim() : ''
        return this.newNote(q)
      }
      case 'newTab':
      case 'find':
        if (this.screen !== 'main') this.screen = 'main'
        return this.newTab()
      case 'closeTab':
        if (this.screen === 'settings') return void (this.screen = 'main')
        return this.closeTab()
      case 'nextTab':
        return this.cycleTab(1)
      case 'prevTab':
        return this.cycleTab(-1)
      case 'toggleSidebar':
        this.settings.session.sidebarCollapsed = !this.settings.session.sidebarCollapsed
        return
      case 'toggleView':
        if (this.activeTab?.path) this.setView(this.activeTab.id, this.activeTab.view === 'rich' ? 'markdown' : 'rich')
        return
      case 'toggleFavorite':
        if (path) this.toggleFavorite(path)
        return
      case 'print':
        return this.print()
      case 'settings':
        this.screen = this.screen === 'settings' ? 'main' : 'settings'
        return
      case 'showShortcuts':
        this.modal = this.modal?.kind === 'shortcuts' ? null : { kind: 'shortcuts', customize: false }
        return
      case 'renameNote':
        if (path) this.handles.get(this.activeId!)?.focusTitle?.()
        return
      case 'revealNote':
        if (path) api.revealNote(path).catch((e) => this.showToast(String(e)))
        return
      case 'deleteNote':
        if (path) this.deleteNote(path)
        return
      case 'openRepo':
        if (REPO_URL) api.openUrl(REPO_URL)
        else this.showToast('The repository link isn’t set up yet')
        return
    }
  }

  // ---------- modals & toasts ----------

  confirm(opts: { title: string; message: string; ok: string; danger?: boolean }): Promise<boolean> {
    return new Promise((resolve) => {
      this.modal = { kind: 'confirm', danger: false, ...opts, resolve }
    })
  }

  closeModal() {
    const m = this.modal
    this.modal = null
    if (m?.kind === 'confirm') m.resolve(false)
    this.recordingShortcut = false
  }

  showToast(text: string) {
    const id = Date.now()
    this.toast = { text, id }
    setTimeout(() => {
      if (this.toast?.id === id) this.toast = null
    }, 4000)
  }
}

export const app = new App()
