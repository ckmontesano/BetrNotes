<script lang="ts">
  import { app, type Tab } from '../lib/app.svelte'
  import { formatKeys } from '../lib/shortcuts'
  import Icon from './Icon.svelte'

  const title = (t: Tab) => (t.path ? (app.noteByPath.get(t.path)?.title ?? t.path.split('/').pop()!.replace(/\.md$/i, '')) : 'New tab')
  const dirty = (t: Tab) => {
    const d = t.path ? app.docs[t.path] : null
    return !!d && d.content !== d.saved
  }

  function onKey(e: KeyboardEvent, i: number) {
    // Arrow keys move between tabs, as in a tab list.
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const n = app.tabs.length
    const next = app.tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + n) % n]
    app.activate(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }
</script>

<div class="bar">
  {#if app.settings.session.sidebarCollapsed}
    <button class="icon-btn expand" aria-label={`Show sidebar (${formatKeys(app.shortcuts.toggleSidebar)})`} title="Show sidebar" onclick={() => app.run('toggleSidebar')}>
      <Icon name="sidebar" />
    </button>
  {/if}
  <div class="tabs" role="tablist" aria-label="Open notes">
    {#each app.tabs as tab, i (tab.id)}
      {@const active = tab.id === app.activeId}
      {@const prevActive = i > 0 && app.tabs[i - 1].id === app.activeId}
      <div class="tab" class:active class:sep={i > 0 && !active && !prevActive}>
        <button
          id={`tab-${tab.id}`}
          role="tab"
          aria-selected={active}
          aria-controls={`panel-${tab.id}`}
          tabindex={active ? 0 : -1}
          class="tab-btn"
          title={tab.path ?? 'New tab'}
          onclick={() => app.activate(tab.id)}
          onauxclick={(e) => e.button === 1 && app.closeTab(tab.id)}
          onkeydown={(e) => onKey(e, i)}>
          <span class="label">{title(tab)}</span>
          {#if dirty(tab)}<span class="dot" aria-label="Unsaved changes"></span>{/if}
        </button>
        <button class="close" aria-label={`Close ${title(tab)}`} tabindex="-1" onclick={() => app.closeTab(tab.id)}>
          <Icon name="close" size={14} stroke={2} />
        </button>
      </div>
    {/each}
    <button class="icon-btn new" aria-label={`New tab (${formatKeys(app.shortcuts.newTab)})`} title={`New tab  ${formatKeys(app.shortcuts.newTab)}`} onclick={() => app.newTab()}>
      <Icon name="plus" stroke={2} />
    </button>
  </div>
  <span class="hint">{formatKeys(app.shortcuts.nextTab)} next · {formatKeys(app.shortcuts.prevTab)} previous</span>
</div>

<style>
  .bar {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 8px 12px 0;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex: none;
  }
  .expand {
    align-self: center;
    margin-bottom: 4px;
    color: var(--muted);
  }
  .tabs {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tab {
    position: relative;
    display: flex;
    align-items: center;
    height: 38px;
    min-width: 132px;
    max-width: 220px;
    border-radius: 8px 8px 0 0;
    border: 1px solid transparent;
    color: var(--muted-2);
    flex: none;
  }
  .tab.sep::before {
    content: '';
    position: absolute;
    left: -2px;
    top: 10px;
    bottom: 10px;
    width: 1px;
    background: var(--tab-sep);
  }
  .tab:not(.active):hover {
    background: var(--hover);
  }
  .tab.active {
    background: var(--bg);
    border-color: var(--border);
    border-bottom-color: var(--bg);
    margin-bottom: -1px;
    height: 39px;
    color: var(--text);
    font-weight: 500;
  }
  .tab-btn {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 4px 0 14px;
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 13px;
    font-weight: inherit;
    text-align: left;
  }
  .label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 3px;
    background: var(--muted);
    flex: none;
  }
  .close {
    width: 24px;
    height: 24px;
    margin-right: 6px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--muted);
    display: flex;
    align-items: center;
    justify-content: center;
    visibility: hidden;
    flex: none;
  }
  .tab.active .close,
  .tab:hover .close {
    visibility: visible;
  }
  .close:hover {
    background: var(--hover);
    color: var(--text);
  }
  .new {
    margin-bottom: 1px;
    color: var(--muted-2);
  }
  .hint {
    margin-left: auto;
    align-self: center;
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    padding-bottom: 4px;
  }
  @media (max-width: 900px) {
    .hint {
      display: none;
    }
  }
</style>
