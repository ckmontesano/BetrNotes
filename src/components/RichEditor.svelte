<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { app, type Doc } from '../lib/app.svelte'
  import { createRichEditor, type FormatState, type RichEditor } from '../lib/editor'

  let {
    path,
    doc,
    onReady,
    onFormat,
  }: {
    path: string
    doc: Doc
    onReady: (ed: RichEditor | null) => void
    onFormat: (f: FormatState) => void
  } = $props()

  let host: HTMLDivElement
  let editor: RichEditor | null = null
  let seenVersion = untrack(() => doc.version)

  // Editor options come from settings; changing them rebuilds the editor.
  const e = app.settings.editor

  onMount(() => {
    let cancelled = false
    createRichEditor(host, {
      markdown: doc.content,
      markdownShortcuts: e.markdownShortcuts,
      spellcheck: e.spellcheck,
      smartQuotes: e.smartQuotes,
      onChange: (md) => app.edit(path, md),
      onFormat,
      resolveImage: (src) => app.resolveImage(path, src),
      saveImage: (file) => app.saveImage(path, file),
      openLink: (href) => app.followLink(path, href),
    }).then((ed) => {
      if (cancelled) {
        ed.destroy()
        return
      }
      editor = ed
      onReady(ed)
    })
    return () => {
      cancelled = true
      onReady(null)
      editor?.destroy()
      editor = null
    }
  })

  // Content replaced from disk (external edit, reload): push it into the editor.
  $effect(() => {
    const v = doc.version
    if (v !== seenVersion && editor) {
      seenVersion = v
      editor.setMarkdown(doc.content)
    }
  })
</script>

<div class="rich" bind:this={host}></div>

<style>
  .rich {
    flex: 1;
  }
</style>
