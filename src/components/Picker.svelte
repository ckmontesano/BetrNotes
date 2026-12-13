<script lang="ts">
  import { app, type Tab } from '../lib/app.svelte'
  import { api } from '../lib/api'
  import { formatKeys, isMac } from '../lib/shortcuts'
  import { pickerAge } from '../lib/util'
  import type { SearchHit } from '../lib/types'
  import Icon from './Icon.svelte'

  let { tab, active }: { tab: Tab; active: boolean } = $props()

  type Filter = 'all' | 'fav' | 'recent'
  const query = $derived(tab.query ?? '')
  let filter = $state<Filter>('all')
  let hits = $state<SearchHit[]>([])
  let sel = $state(0)
  let input: HTMLInputElement | undefined = $state()
  let list: HTMLUListElement | undefined = $state()
  let seq = 0

  // Search again when the query, filter or the notes on disk change.
  $effect(() => {
    const q = query
    void app.notes
    const mine = ++seq
    const t = setTimeout(async () => {
      try {
        const r = await api.searchNotes(q, 300)
        if (mine === seq) hits = r
      } catch (e) {
        app.showToast(String(e))
      }
    }, q ? 60 : 0)
    return () => clearTimeout(t)
  })

  const recentSet = $derived(new Set(app.settings.session.recents.slice(0, Math.max(app.settings.files.recentsCount, 10))))
  const rows = $derived.by(() => {
    if (filter === 'fav') return hits.filter((h) => app.isFavorite(h.path))
    if (filter === 'recent') {
      const r = hits.filter((h) => recentSet.has(h.path))
      // Without a query, recent means the order notes were opened in.
      if (!query.trim()) r.sort((a, b) => app.settings.session.recents.indexOf(a.path) - app.settings.session.recents.indexOf(b.path))
      return r
    }
    return hits
  })

  $effect(() => {
    void rows
    sel = 0
  })

  // Focus the search box when this tab becomes active.
  $effect(() => {
    void app.pickerFocus
    if (active) queueMicrotask(() => input?.focus())
  })

  const countLabel = $derived(query.trim() || filter !== 'all' ? `${rows.length} found` : 'Sorted by last edited')
  const mod = isMac ? '⌘' : 'Ctrl+'

  function open(i: number, newTab: boolean) {
    const h = rows[i]
    if (h) app.openNote(h.path, newTab ? { newTab: true } : { inPlace: true })
  }

  function scrollSel() {
    queueMicrotask(() => list?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }))
  }

  function onKey(e: KeyboardEvent) {
    const modKey = isMac ? e.metaKey : e.ctrlKey
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      sel = Math.min(sel + 1, rows.length - 1)
      scrollSel()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      sel = Math.max(sel - 1, 0)
      scrollSel()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (rows.length) open(sel, modKey)
      else if (query.trim()) app.newNote(query.trim())
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (query) app.setPickerQuery(tab.id, '')
      else if (app.tabs.length > 1) app.closeTab(tab.id)
    }
  }

  const filters: [Filter, string][] = [
    ['all', 'All notes'],
    ['fav', 'Favorites'],
    ['recent', 'Recent'],
  ]
</script>

<section class="picker">
  <div class="inner">
    <div class="head">
      <h1>Open a note</h1>
      <p>Pick a note for this tab, or press {formatKeys(app.shortcuts.newNote)} to start a new one.</p>
    </div>

    <label class="search">
      <Icon name="search" size={18} />
      <span class="visually-hidden">Search notes</span>
      <input
        bind:this={input}
        value={query}
        oninput={(e) => app.setPickerQuery(tab.id, e.currentTarget.value)}
        onkeydown={onKey}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls={`results-${tab.id}`}
        aria-activedescendant={rows[sel] ? `opt-${tab.id}-${sel}` : undefined}
        autocomplete="off"
        spellcheck="false"
        placeholder={`Search ${app.notes.length} ${app.notes.length === 1 ? 'note' : 'notes'} by title or text…`} />
      <span class="esc">esc</span>
    </label>

    <div class="filters">
      {#each filters as [id, label] (id)}
        <button class="chip" aria-pressed={filter === id} onclick={() => (filter = id)}>{label}</button>
      {/each}
      <span class="count">{countLabel}</span>
    </div>

    {#if rows.length}
      <ul class="results" role="listbox" id={`results-${tab.id}`} aria-label="Notes" bind:this={list}>
        {#each rows as n, i (n.path)}
          <li
            id={`opt-${tab.id}-${i}`}
            role="option"
            aria-selected={i === sel}
            onmousemove={() => (sel = i)}
            onclick={(e) => open(i, isMac ? e.metaKey : e.ctrlKey)}
            onkeydown={() => {}}>
            <Icon name="file" />
            <div class="text">
              <span class="t">{n.title}</span>
              {#if n.snippet}
                <span class="snip">{n.snippet}</span>
              {:else}
                <span class="p mono">{n.path}</span>
              {/if}
            </div>
            {#if app.isFavorite(n.path)}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="fav" role="img" aria-label="Favorite"
                ><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
            {/if}
            <span class="when">{pickerAge(n.modified)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        {#if query.trim()}
          No notes match. Press ↵ or {formatKeys(app.shortcuts.newNote)} to create “{query.trim()}”.
        {:else if filter === 'fav'}
          No favorites yet. Star a note from its toolbar.
        {:else if app.notes.length === 0}
          No notes yet. Press {formatKeys(app.shortcuts.newNote)} to write your first one.
        {:else}
          Nothing here yet.
        {/if}
      </div>
    {/if}

    <div class="keys">
      <span>↑ ↓ move</span><span>↵ open in this tab</span><span>{mod}↵ open in a new tab</span><span>esc close tab</span>
    </div>
  </div>
</section>

<style>
  .picker {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 56px 32px 48px;
  }
  .inner {
    max-width: 760px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  h1 {
    margin: 0;
    font-size: 28px;
    line-height: 1.2;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .head p {
    margin: 0;
    font-size: 14px;
    color: var(--muted);
  }
  .search {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 52px;
    padding: 0 16px;
    border: 1.5px solid var(--accent);
    border-radius: 10px;
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 14%, transparent);
    color: var(--muted-2);
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    font-size: 16px;
    color: var(--text);
    background: transparent;
  }
  .search input::placeholder {
    color: var(--placeholder);
  }
  .esc {
    font-size: 12px;
    color: var(--muted);
    border: 1px solid var(--divider);
    border-radius: 5px;
    padding: 2px 6px;
  }
  .filters {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .chip {
    height: 32px;
    padding: 0 12px;
    border-radius: 16px;
    border: 1px solid var(--divider);
    background: var(--bg);
    color: var(--text-2);
    font-size: 13px;
    font-weight: 500;
  }
  .chip[aria-pressed='true'] {
    background: var(--text);
    border-color: var(--text);
    color: var(--bg);
  }
  .count {
    margin-left: auto;
    font-size: 13px;
    color: var(--muted);
  }
  .results {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--border-soft);
    border-radius: 10px;
    overflow: hidden;
  }
  li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 11px 16px;
    cursor: pointer;
    color: var(--muted);
  }
  li + li {
    border-top: 1px solid var(--border-soft);
  }
  li[aria-selected='true'] {
    background: color-mix(in srgb, var(--accent) 8%, var(--bg));
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .t {
    font-size: 14px;
    font-weight: 500;
    color: var(--text);
  }
  .p,
  .snip {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .fav {
    color: var(--star);
    flex: none;
  }
  .when {
    font-size: 12px;
    width: 72px;
    text-align: right;
    flex: none;
  }
  .empty {
    padding: 24px;
    text-align: center;
    font-size: 14px;
    color: var(--muted);
  }
  .keys {
    display: flex;
    gap: 20px;
    font-size: 12px;
    color: var(--muted);
    flex-wrap: wrap;
  }
</style>
