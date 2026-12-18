// Rich-text editing on top of Milkdown (ProseMirror + remark). The editor's
// document is always the note's Markdown: it parses on load and serializes on
// every change.

import {
  Editor,
  rootCtx,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  serializerCtx,
  preserveSourceCtx,
  remarkStringifyOptionsCtx,
} from '@milkdown/kit/core'
import type { Ctx, MilkdownPlugin } from '@milkdown/kit/ctx'
import {
  commonmark,
  schema as cmSchema,
  commands as cmCommands,
  keymap as cmKeymap,
  plugins as cmPlugins,
  inputRules as cmInputRules,
  markInputRules as cmMarkInputRules,
  toggleStrongCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  wrapInHeadingCommand,
  turnIntoTextCommand,
  toggleBulletListCommand,
  toggleOrderedListCommand,
  wrapInBlockquoteCommand,
  createCodeBlockCommand,
  insertHrCommand,
  insertImageCommand,
  setLinkCommand,
  removeLinkCommand,
  listItemSchema,
  imageSchema,
} from '@milkdown/kit/preset/commonmark'
import {
  schema as gfmSchema,
  commands as gfmCommands,
  keymap as gfmKeymap,
  plugins as gfmPlugins,
  inputRules as gfmInputRules,
  markInputRules as gfmMarkInputRules,
  pasteRules as gfmPasteRules,
  toggleStrikethroughCommand,
  toggleTaskListCommand,
  insertTableCommand,
  getGfmFormat,
} from '@milkdown/kit/preset/gfm'
import { history, undoCommand, redoCommand } from '@milkdown/kit/plugin/history'
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener'
import { clipboard } from '@milkdown/kit/plugin/clipboard'
import { cursor } from '@milkdown/kit/plugin/cursor'
import { callCommand, replaceAll, $prose, $view } from '@milkdown/kit/utils'
import { Plugin, PluginKey } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import type { Node as PMNode } from '@milkdown/kit/prose/model'
import { inputRules, smartQuotes, emDash, ellipsis } from '@milkdown/kit/prose/inputrules'

// Keep the full presets referenced so tree-shaking can't drop side-effect registrations.
void commonmark

export type BlockKind = 'paragraph' | 'heading1' | 'heading2' | 'heading3' | 'heading4' | 'codeBlock' | 'other'

export interface FormatState {
  bold: boolean
  italic: boolean
  strike: boolean
  inlineCode: boolean
  link: string | null
  block: BlockKind
  list: 'bullet' | 'ordered' | 'task' | null
  quote: boolean
  /** Whether the note has task items, and whether they're all checked. */
  hasTasks: boolean
  allChecked: boolean
}

export const EMPTY_FORMAT: FormatState = {
  bold: false, italic: false, strike: false, inlineCode: false, link: null,
  block: 'paragraph', list: null, quote: false, hasTasks: false, allChecked: false,
}

export interface RichEditorOptions {
  markdown: string
  markdownShortcuts: boolean
  spellcheck: boolean
  smartQuotes: boolean
  onChange: (markdown: string) => void
  onFormat: (state: FormatState) => void
  /** Turn a src from the Markdown into a URL the webview can load. */
  resolveImage: (src: string) => string
  /** Save a pasted or dropped image; returns the src to put in the note. */
  saveImage: (file: File) => Promise<string | null>
  /** Mod/Ctrl-click on a link. */
  openLink: (href: string) => void
}

export interface RichEditor {
  run(action: string): boolean
  setLink(href: string, text?: string): boolean
  removeLink(): boolean
  insertImage(src: string, alt?: string): void
  getMarkdown(): string
  setMarkdown(markdown: string): void
  selectedText(): string
  focus(): void
  destroy(): Promise<void>
}

function taskStats(doc: PMNode): { hasTasks: boolean; allChecked: boolean } {
  let hasTasks = false
  let allChecked = true
  doc.descendants((n) => {
    if (n.type.name === 'list_item' && n.attrs.checked != null) {
      hasTasks = true
      if (!n.attrs.checked) allChecked = false
    }
  })
  return { hasTasks, allChecked: hasTasks && allChecked }
}

/** Check every task item, or uncheck them all if they're all checked already. */
export function toggleAllChecks(view: EditorView): boolean {
  const { hasTasks, allChecked } = taskStats(view.state.doc)
  if (!hasTasks) return false
  const tr = view.state.tr
  view.state.doc.descendants((n, pos) => {
    if (n.type.name === 'list_item' && n.attrs.checked != null) {
      tr.setNodeMarkup(pos, undefined, { ...n.attrs, checked: !allChecked })
    }
  })
  view.dispatch(tr)
  return true
}

function formatOf(ctx: Ctx, view: EditorView): FormatState {
  const f = getGfmFormat(ctx, view.state)
  let block: BlockKind = 'other'
  if (f.block === 'paragraph') block = 'paragraph'
  else if (f.block === 'heading' && f.headingLevel && f.headingLevel <= 4) block = `heading${f.headingLevel}` as BlockKind
  else if (f.block === 'code_block') block = 'codeBlock'
  return {
    bold: f.strong,
    italic: f.emphasis,
    strike: f.strikethrough,
    inlineCode: f.inlineCode,
    link: f.link?.href ?? null,
    block,
    list: f.list,
    quote: f.blockquote,
    ...taskStats(view.state.doc),
  }
}

/** Task list items get a real checkbox; other list items render as usual. */
const listItemView = $view(listItemSchema.node, () => (node, view, getPos) => {
  const li = document.createElement('li')
  const content = document.createElement('div')
  content.className = 'li-content'
  let box: HTMLInputElement | null = null

  const render = (n: PMNode) => {
    const isTask = n.attrs.checked != null
    li.dataset.itemType = isTask ? 'task' : 'item'
    if (isTask) {
      li.dataset.checked = String(!!n.attrs.checked)
      if (!box) {
        box = document.createElement('input')
        box.type = 'checkbox'
        box.contentEditable = 'false'
        box.setAttribute('aria-label', 'Done')
        box.addEventListener('mousedown', (e) => e.preventDefault())
        // Not a prevented click: the browser would put the box back to its old state afterwards.
        box.addEventListener('change', (e) => {
          const checked = (e.currentTarget as HTMLInputElement).checked
          const pos = getPos()
          if (pos == null) return
          const cur = view.state.doc.nodeAt(pos)
          if (!cur) return
          view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...cur.attrs, checked }))
        })
        li.prepend(box)
      }
      box.checked = !!n.attrs.checked
    } else {
      delete li.dataset.checked
      box?.remove()
      box = null
    }
  }
  li.append(content)
  render(node)
  return {
    dom: li,
    contentDOM: content,
    update: (n) => {
      if (n.type !== node.type) return false
      render(n)
      return true
    },
    ignoreMutation: (m) => m.type === 'attributes' || (box != null && m.target === box),
  }
})

export async function createRichEditor(root: HTMLElement, opts: RichEditorOptions): Promise<RichEditor> {
  let suppress = false

  const imageView = $view(imageSchema.node, () => (node) => {
    const img = document.createElement('img')
    const set = (n: PMNode) => {
      img.src = opts.resolveImage(n.attrs.src)
      img.alt = n.attrs.alt ?? ''
      if (n.attrs.title) img.title = n.attrs.title
    }
    set(node)
    return {
      dom: img,
      update: (n) => {
        if (n.type !== node.type) return false
        set(n)
        return true
      },
    }
  })

  const imageFiles = (list: FileList | null | undefined) =>
    Array.from(list ?? []).filter((f) => f.type.startsWith('image/'))

  const insertFiles = (view: EditorView, files: File[], pos?: number) => {
    for (const file of files) {
      opts.saveImage(file).then((src) => {
        if (!src) return
        const type = view.state.schema.nodes.image
        const node = type.create({ src, alt: file.name.replace(/\.[^.]+$/, ''), title: '' })
        const at = pos ?? view.state.selection.from
        view.dispatch(view.state.tr.insert(Math.min(at, view.state.doc.content.size), node))
      })
    }
  }

  const behaviour = $prose(
    (ctx) =>
      new Plugin({
        key: new PluginKey('betrnotes-behaviour'),
        view: (view) => {
          opts.onFormat(formatOf(ctx, view))
          return { update: (v) => opts.onFormat(formatOf(ctx, v)) }
        },
        props: {
          handlePaste: (view, event) => {
            const files = imageFiles(event.clipboardData?.files)
            if (!files.length) return false
            insertFiles(view, files)
            return true
          },
          handleDrop: (view, event) => {
            const files = imageFiles((event as DragEvent).dataTransfer?.files)
            if (!files.length) return false
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
            insertFiles(view, files, at)
            return true
          },
          handleDOMEvents: {
            click: (_view, event) => {
              const a = (event.target as HTMLElement).closest('a')
              if (a && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                opts.openLink(a.getAttribute('href') ?? '')
                return true
              }
              return false
            },
          },
        },
      }),
  )

  const plugins: (MilkdownPlugin | MilkdownPlugin[] | readonly MilkdownPlugin[])[] = [
    cmSchema, cmCommands, cmKeymap, cmPlugins,
    gfmSchema, gfmCommands, gfmKeymap, gfmPlugins, gfmPasteRules,
    history, listener, clipboard, cursor,
    listItemView, imageView, behaviour,
  ]
  if (opts.markdownShortcuts) plugins.push(cmInputRules, cmMarkInputRules, gfmInputRules, gfmMarkInputRules)
  if (opts.smartQuotes) plugins.push($prose(() => inputRules({ rules: [...smartQuotes, emDash, ellipsis] })))

  let editor = Editor.make().config((ctx) => {
    ctx.set(rootCtx, root)
    ctx.set(defaultValueCtx, opts.markdown)
    // Keep the file as it was written: untouched blocks keep their exact text,
    // and only blocks the user edits are re-serialized.
    ctx.set(preserveSourceCtx, true)
    ctx.update(remarkStringifyOptionsCtx, (prev) => ({
      ...prev,
      bullet: '-' as const,
      rule: '-' as const,
      handlers: {
        ...prev.handlers,
        // The GFM serializer escapes every "~" in case it starts strikethrough.
        // A lone tilde (as in ~/Documents) can't, so leave it as typed.
        text: (node, _parent, state, info) => {
          const out = state.safe(node.value, info)
          return (node.value.match(/~/g) ?? []).length === 1 ? out.replace('\\~', '~') : out
        },
      },
    }))
    ctx.update(editorViewOptionsCtx, (prev) => ({
      ...prev,
      attributes: { class: 'note-prose', spellcheck: String(opts.spellcheck), 'aria-label': 'Note text' },
    }))
    ctx.get(listenerCtx).markdownUpdated((_ctx, markdown, prev) => {
      if (!suppress && markdown !== prev) opts.onChange(markdown)
    })
  })
  for (const p of plugins) editor = editor.use(p as MilkdownPlugin | MilkdownPlugin[])
  await editor.create()

  const view = () => editor.ctx.get(editorViewCtx)
  const call = (key: Parameters<typeof callCommand>[0], payload?: unknown) => editor.action(callCommand(key, payload))

  const actions: Record<string, () => boolean> = {
    undo: () => call(undoCommand.key),
    redo: () => call(redoCommand.key),
    bold: () => call(toggleStrongCommand.key),
    italic: () => call(toggleEmphasisCommand.key),
    strike: () => call(toggleStrikethroughCommand.key),
    inlineCode: () => call(toggleInlineCodeCommand.key),
    paragraph: () => call(turnIntoTextCommand.key),
    heading1: () => call(wrapInHeadingCommand.key, 1),
    heading2: () => call(wrapInHeadingCommand.key, 2),
    heading3: () => call(wrapInHeadingCommand.key, 3),
    bulletList: () => call(toggleBulletListCommand.key),
    orderedList: () => call(toggleOrderedListCommand.key),
    taskList: () => call(toggleTaskListCommand.key),
    quote: () => call(wrapInBlockquoteCommand.key),
    codeBlock: () => call(createCodeBlockCommand.key),
    table: () => call(insertTableCommand.key, { row: 3, col: 3 }),
    divider: () => call(insertHrCommand.key),
    toggleAllChecks: () => toggleAllChecks(view()),
  }

  return {
    run(action) {
      const fn = actions[action]
      if (!fn) return false
      const ok = fn()
      view().focus()
      return ok
    },
    setLink: (href, text) => call(setLinkCommand.key, { href, text }),
    removeLink: () => call(removeLinkCommand.key),
    insertImage: (src, alt = '') => {
      call(insertImageCommand.key, { src, alt })
    },
    getMarkdown: () => editor.action((ctx) => ctx.get(serializerCtx)(ctx.get(editorViewCtx).state.doc)),
    setMarkdown(markdown) {
      suppress = true
      try {
        editor.action(replaceAll(markdown))
      } finally {
        suppress = false
      }
    },
    selectedText() {
      const { from, to } = view().state.selection
      return view().state.doc.textBetween(from, to, ' ')
    },
    focus: () => view().focus(),
    destroy: async () => {
      await editor.destroy()
    },
  }
}

/** Render Markdown to HTML with the same schema, for printing. */
export async function renderMarkdownHTML(markdown: string, resolveImage: (src: string) => string): Promise<string> {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;visibility:hidden'
  document.body.append(host)
  try {
    const ed = await createRichEditor(host, {
      markdown,
      markdownShortcuts: false,
      spellcheck: false,
      smartQuotes: false,
      onChange: () => {},
      onFormat: () => {},
      resolveImage,
      saveImage: async () => null,
      openLink: () => {},
    })
    const html = host.querySelector('.note-prose')?.innerHTML ?? ''
    await ed.destroy()
    return html
  } finally {
    host.remove()
  }
}
