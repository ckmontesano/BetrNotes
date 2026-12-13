<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { app, type EditorHandle, type Tab } from '../lib/app.svelte'
  import { EMPTY_FORMAT, type FormatState, type RichEditor as RichEditorApi } from '../lib/editor'
  import { basename, editedAgo, wordCount } from '../lib/util'
  import Toolbar from './Toolbar.svelte'
  import RichEditor from './RichEditor.svelte'
  import MarkdownEditor from './MarkdownEditor.svelte'
  import Icon from './Icon.svelte'

  let { tab, active }: { tab: Tab; active: boolean } = $props()

  const path = $derived(tab.path!)
  const doc = $derived(app.docs[path])
  const note = $derived(app.noteByPath.get(path))
  const noteTitle = $derived(note?.title ?? basename(path).replace(/\.md$/i, ''))
  let titleValue = $state('')
  let titleEl: HTMLInputElement | undefined = $state()
  let editingTitle = $state(false)
  let localFormat = $state<FormatState>(EMPTY_FORMAT)
  let now = $state(Date.now())

  $effect(() => {
    if (!editingTitle) titleValue = noteTitle
  })

  const handle: EditorHandle = {
    focusTitle: () => {
      titleEl?.focus()
      titleEl?.select()
    },
  }
  onMount(() => {
    app.handles.set(tab.id, handle)
    const t = setInterval(() => (now = Date.now()), 30_000)
    return () => clearInterval(t)
  })
  onDestroy(() => {
    if (app.handles.get(tab.id) === handle) app.handles.delete(tab.id)
  })

  const format = $derived.by<FormatState>(() => {
    if (tab.view === 'markdown') return { ...EMPTY_FORMAT, ...app.markdownFormat(doc?.content ?? '') }
    return localFormat
  })

  function onFormat(f: FormatState) {
    localFormat = f
    if (active) app.format = f
  }
  $effect(() => {
    if (active) app.format = localFormat
  })

  function onRichReady(ed: RichEditorApi | null) {
    handle.rich = ed
  }
  function onTextarea(el: HTMLTextAreaElement | null) {
    handle.textarea = el
  }

  async function commitTitle() {
    editingTitle = false
    const v = titleValue.trim()
    if (!v || v === noteTitle) {
      titleValue = noteTitle
      return
    }
    const ok = await app.renameNote(path, v)
    if (!ok) titleValue = noteTitle
  }

  function onTitleKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault()
      titleEl?.blur()
      queueMicrotask(() => (tab.view === 'rich' ? handle.rich?.focus() : handle.textarea?.focus()))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      titleValue = noteTitle
      editingTitle = false
      titleEl?.blur()
    }
  }

  const crumbs = $derived([basename(app.info?.notesRoot ?? 'BetrNotes'), ...path.split('/')])
  const dirty = $derived(!!doc && doc.content !== doc.saved)
  const status = $derived(!doc ? '' : doc.saving ? 'Saving…' : dirty ? 'Edited' : 'Saved')
  const words = $derived(doc ? wordCount(doc.content) : 0)
  const metaLine = $derived(
    [
      doc?.modified ? `Edited ${editedAgo(doc.modified, now)}` : '',
      status,
      app.settings.editor.showWordCount ? `${words} ${words === 1 ? 'word' : 'words'}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  )
  const editorKey = $derived.by(() => {
    const e = app.settings.editor
    return `${e.markdownShortcuts}|${e.spellcheck}|${e.smartQuotes}`
  })
</script>

<Toolbar {tab} {format} />

{#if doc?.conflict}
  <div class="banner" role="alert">
    <Icon name="alert" />
    <span class="grow">This note changed outside BetrNotes while you had unsaved edits.</span>
    <button class="btn" onclick={() => app.reloadFromDisk(path)}>Use the file on disk</button>
    <button class="btn primary" onclick={() => app.keepMine(path)}>Keep my version</button>
  </div>
{:else if doc?.missing}
  <div class="banner" role="alert">
    <Icon name="alert" />
    <span class="grow">This note’s file was moved or deleted outside BetrNotes.</span>
    <button class="btn" onclick={() => app.closeTab(tab.id)}>Close tab</button>
    <button class="btn primary" onclick={() => app.recreateMissing(path)}>Save it again</button>
  </div>
{:else if doc?.error}
  <div class="banner" role="alert">
    <Icon name="alert" />
    <span class="grow">{doc.error}</span>
    <button class="btn" onclick={() => app.flush(path)}>Try again</button>
  </div>
{/if}

<div class="scroll">
  <article class:wide={app.settings.appearance.noteWidth === 'full'}>
    <div class="crumbs mono" title={app.absPath(path)}>{crumbs.join(' / ')}</div>
    <label class="visually-hidden" for={`title-${tab.id}`}>Note title (renames the file)</label>
    <input
      id={`title-${tab.id}`}
      class="title"
      bind:this={titleEl}
      bind:value={titleValue}
      onfocus={() => (editingTitle = true)}
      onblur={commitTitle}
      onkeydown={onTitleKey}
      spellcheck="false"
      autocomplete="off"
      placeholder="Untitled" />
    <div class="meta">{metaLine}</div>

    {#if doc?.loaded && !doc.missing}
      {#if tab.view === 'rich'}
        {#key editorKey}
          <RichEditor {path} {doc} onReady={onRichReady} {onFormat} />
        {/key}
      {:else}
        <MarkdownEditor {path} {doc} onReady={onTextarea} />
      {/if}
    {:else if !doc?.loaded}
      <p class="loading">Opening…</p>
    {/if}
  </article>
</div>

<style>
  .banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 16px;
    background: color-mix(in srgb, var(--star) 14%, var(--bg));
    border-bottom: 1px solid var(--border);
    font-size: 13px;
    flex: none;
  }
  .banner :global(svg) {
    color: var(--star);
    flex: none;
  }
  .grow {
    flex: 1;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 40px 32px 0;
  }
  article {
    max-width: var(--note-width);
    margin: 0 auto;
    display: flex;
    flex-direction: column;
  }
  article.wide {
    max-width: none;
  }
  .crumbs {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .title {
    margin: 14px 0 0;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    font-family: var(--note-font);
    font-size: 40px;
    line-height: 1.15;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text);
    width: 100%;
  }
  .title::placeholder {
    color: var(--placeholder);
  }
  .meta {
    margin: 10px 0 22px;
    font-size: 13px;
    color: var(--muted);
  }
  .loading {
    color: var(--muted);
  }
</style>
