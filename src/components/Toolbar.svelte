<script lang="ts">
  import { app, type Tab } from '../lib/app.svelte'
  import { formatKeys } from '../lib/shortcuts'
  import type { FormatState } from '../lib/editor'
  import Icon from './Icon.svelte'
  import MoreMenu from './MoreMenu.svelte'

  let { tab, format }: { tab: Tab; format: FormatState } = $props()

  const k = (id: string) => {
    const keys = formatKeys(app.shortcuts[id] ?? '')
    return keys ? ` (${keys})` : ''
  }
  const fav = $derived(tab.path ? app.isFavorite(tab.path) : false)
  const rich = $derived(tab.view === 'rich')
  const blockValue = $derived(
    format.block === 'heading1' || format.block === 'heading2' || format.block === 'heading3' || format.block === 'codeBlock'
      ? format.block
      : 'paragraph',
  )

  function onBlock(e: Event) {
    const v = (e.currentTarget as HTMLSelectElement).value
    app.runFormat(v)
  }

  // Keep focus in the editor when clicking toolbar buttons.
  const keepFocus = (e: MouseEvent) => e.preventDefault()
</script>

{#snippet btn(action: string, label: string, icon: string, pressed?: boolean)}
  <button
    class="icon-btn"
    aria-label={label + k(action)}
    title={label + k(action)}
    aria-pressed={pressed === undefined ? undefined : pressed}
    onmousedown={keepFocus}
    onclick={() => app.runFormat(action)}><Icon name={icon} /></button>
{/snippet}

<div class="toolbar" role="toolbar" aria-label="Formatting">
  {@render btn('undo', 'Undo', 'undo')}
  {@render btn('redo', 'Redo', 'redo')}
  <span class="sep" aria-hidden="true"></span>
  <label class="block-select">
    <span class="visually-hidden">Text style</span>
    <select value={blockValue} onchange={onBlock}>
      <option value="paragraph">Paragraph</option>
      <option value="heading1">Heading 1</option>
      <option value="heading2">Heading 2</option>
      <option value="heading3">Heading 3</option>
      <option value="codeBlock">Code block</option>
    </select>
    <Icon name="chevronDown" size={14} stroke={2} />
  </label>
  <span class="sep" aria-hidden="true"></span>
  <button class="icon-btn glyph bold" aria-label={'Bold' + k('bold')} title={'Bold' + k('bold')} aria-pressed={rich ? format.bold : undefined} onmousedown={keepFocus} onclick={() => app.runFormat('bold')}>B</button>
  <button class="icon-btn glyph italic" aria-label={'Italic' + k('italic')} title={'Italic' + k('italic')} aria-pressed={rich ? format.italic : undefined} onmousedown={keepFocus} onclick={() => app.runFormat('italic')}>I</button>
  <button class="icon-btn glyph strike" aria-label={'Strikethrough' + k('strike')} title={'Strikethrough' + k('strike')} aria-pressed={rich ? format.strike : undefined} onmousedown={keepFocus} onclick={() => app.runFormat('strike')}>S</button>
  {@render btn('inlineCode', 'Inline code', 'code', rich ? format.inlineCode : undefined)}
  {@render btn('link', 'Link', 'link', rich ? !!format.link : undefined)}
  <span class="sep" aria-hidden="true"></span>
  {@render btn('bulletList', 'Bulleted list', 'bulletList', rich ? format.list === 'bullet' : undefined)}
  {@render btn('orderedList', 'Numbered list', 'orderedList', rich ? format.list === 'ordered' : undefined)}
  {@render btn('taskList', 'Checklist', 'checklist', rich ? format.list === 'task' : undefined)}
  <button
    class="check-all"
    disabled={!format.hasTasks}
    aria-label={(format.allChecked ? 'Uncheck all checkboxes in this note' : 'Check all checkboxes in this note') + k('toggleAllChecks')}
    title={(format.allChecked ? 'Uncheck all' : 'Check all') + k('toggleAllChecks')}
    onmousedown={keepFocus}
    onclick={() => app.runFormat('toggleAllChecks')}>
    <Icon name="checkAll" />{format.allChecked ? 'Uncheck all' : 'Check all'}
  </button>
  <span class="sep" aria-hidden="true"></span>
  {@render btn('quote', 'Quote', 'quote', rich ? format.quote : undefined)}
  {@render btn('codeBlock', 'Code block', 'codeBlock')}
  {@render btn('table', 'Table', 'table')}
  {@render btn('image', 'Image', 'image')}
  {@render btn('divider', 'Divider', 'divider')}

  <div class="right">
    <div class="seg view-mode" role="group" aria-label={'View mode' + k('toggleView')}>
      <button aria-pressed={tab.view === 'rich'} onclick={() => app.setView(tab.id, 'rich')}>Rich</button>
      <button aria-pressed={tab.view === 'markdown'} onclick={() => app.setView(tab.id, 'markdown')}>Markdown</button>
    </div>
    <button
      class="icon-btn star"
      class:on={fav}
      aria-label={(fav ? 'Unfavorite' : 'Favorite') + k('toggleFavorite')}
      title={(fav ? 'Remove from Favorites' : 'Add to Favorites') + k('toggleFavorite')}
      aria-pressed={fav}
      onclick={() => tab.path && app.toggleFavorite(tab.path)}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill={fav ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={fav ? 0 : 1.75} stroke-linejoin="round" aria-hidden="true"
        ><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
    </button>
    <button class="icon-btn" aria-label={'Print' + k('print')} title={'Print' + k('print')} onclick={() => app.print()}><Icon name="print" /></button>
    <MoreMenu {tab} />
  </div>
</div>

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    padding: 6px 12px;
    border-bottom: 1px solid var(--border-soft);
    color: var(--text-2);
    flex: none;
  }
  .sep {
    width: 1px;
    height: 20px;
    background: var(--divider);
    margin: 0 6px;
    flex: none;
  }
  .glyph {
    font-size: 15px;
  }
  .bold {
    font-weight: 700;
  }
  .italic {
    font-style: italic;
    font-family: Georgia, serif;
  }
  .strike {
    text-decoration: line-through;
  }
  .block-select {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .block-select select {
    appearance: none;
    height: 36px;
    padding: 0 32px 0 10px;
    border: 1px solid var(--divider);
    background: var(--bg);
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
  }
  .block-select :global(svg) {
    position: absolute;
    right: 10px;
    pointer-events: none;
  }
  .check-all {
    height: 36px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .check-all:hover:not(:disabled) {
    background: var(--hover);
  }
  .check-all:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .right {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .view-mode {
    padding: 2px;
    border-radius: 7px;
    margin-right: 8px;
  }
  .view-mode button {
    height: 30px;
    padding: 0 10px;
    font-size: 12px;
    border-radius: 5px;
  }
  .star {
    color: var(--muted);
  }
  .star.on {
    color: var(--star);
  }
  .star[aria-pressed='true'] {
    background: transparent;
  }
</style>
