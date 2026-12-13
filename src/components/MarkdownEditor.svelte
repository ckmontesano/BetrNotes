<script lang="ts">
  import { onMount } from 'svelte'
  import { app, type Doc } from '../lib/app.svelte'

  let { path, doc, onReady }: { path: string; doc: Doc; onReady: (el: HTMLTextAreaElement | null) => void } = $props()
  let el: HTMLTextAreaElement

  function grow() {
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  onMount(() => {
    onReady(el)
    grow()
    return () => onReady(null)
  })

  // Keep the textarea in step when the content changes from disk.
  $effect(() => {
    void doc.version
    if (el && el.value !== doc.content) {
      el.value = doc.content
      grow()
    }
  })

  function onInput() {
    app.edit(path, el.value)
    grow()
  }

  function onKeydown(e: KeyboardEvent) {
    // Tab indents instead of leaving the field; Shift+Tab still moves focus out.
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      document.execCommand('insertText', false, '  ')
    }
  }
</script>

<label class="visually-hidden" for={`md-${path}`}>Markdown source</label>
<textarea
  id={`md-${path}`}
  class="md-source"
  bind:this={el}
  value={doc.content}
  oninput={onInput}
  onkeydown={onKeydown}
  spellcheck={app.settings.editor.spellcheck}></textarea>

<style>
  .md-source {
    width: 100%;
    min-height: 320px;
    margin-bottom: 120px;
    padding: 0;
    border: 0;
    outline: none;
    resize: none;
    overflow: hidden;
    background: transparent;
    font-family: var(--font-mono);
    font-size: 14px;
    line-height: 1.7;
    color: var(--text);
    tab-size: 2;
  }
</style>
