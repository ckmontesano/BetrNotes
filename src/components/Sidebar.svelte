<script lang="ts">
  import { app } from '../lib/app.svelte'
  import { formatKeys } from '../lib/shortcuts'
  import { shortAge } from '../lib/util'
  import Icon from './Icon.svelte'

  const favorites = $derived(
    app.settings.session.favorites.map((p) => app.noteByPath.get(p)).filter((n) => n !== undefined),
  )
  const recents = $derived(
    app.settings.session.recents
      .map((p) => app.noteByPath.get(p))
      .filter((n) => n !== undefined)
      .slice(0, app.settings.files.recentsCount),
  )
  const activePath = $derived(app.activeTab?.path ?? null)
  const folderLabel = $derived(app.settings.notesFolder)
  const keys = $derived(app.shortcuts)
</script>

<aside class="sidebar" aria-label="Sidebar">
  <div class="brand">
    <div class="logo" aria-hidden="true">B</div>
    <div class="brand-text">
      <span class="name">BetrNotes</span>
      <span class="folder mono" title={app.info?.notesRoot}>{folderLabel}</span>
    </div>
    <button
      class="icon-btn collapse"
      aria-label={`Collapse sidebar (${formatKeys(keys.toggleSidebar)})`}
      title={`Collapse sidebar  ${formatKeys(keys.toggleSidebar)}`}
      onclick={() => app.run('toggleSidebar')}><Icon name="sidebar" /></button>
  </div>

  <div class="actions">
    <button class="row search" onclick={() => app.newTab()}>
      <Icon name="search" />
      <span class="grow">Search notes</span>
      <span class="hint">{formatKeys(keys.newTab)}</span>
    </button>
    <button class="row new" onclick={() => app.newNote()}>
      <Icon name="plus" stroke={2} />
      <span class="grow">New Note</span>
      <span class="hint">{formatKeys(keys.newNote)}</span>
    </button>
  </div>

  <div class="lists">
    <nav aria-label="Favorites">
      <div class="heading">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
          ><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
        FAVORITES
      </div>
      {#each favorites as n (n.path)}
        <button class="row note" aria-current={n.path === activePath ? 'page' : undefined} onclick={() => app.openNote(n.path)} title={n.path}>
          <Icon name="file" size={15} />
          <span class="grow ellipsis">{n.title}</span>
        </button>
      {:else}
        <p class="empty">Star a note to keep it here.</p>
      {/each}
    </nav>

    <nav aria-label="Recents">
      <div class="heading"><Icon name="clock" size={13} stroke={2} /> RECENTS</div>
      {#each recents as n (n.path)}
        <button class="row note" aria-current={n.path === activePath ? 'page' : undefined} onclick={() => app.openNote(n.path)} title={n.path}>
          <Icon name="file" size={15} />
          <span class="grow ellipsis">{n.title}</span>
          <span class="age">{shortAge(n.modified)}</span>
        </button>
      {:else}
        <p class="empty">Notes you open show up here.</p>
      {/each}
    </nav>
  </div>

  <div class="footer">
    <button class="row foot" onclick={() => app.newTab()}>
      <Icon name="folder" size={15} />
      <span class="grow">All notes</span>
      <span class="hint">{app.notes.length}</span>
    </button>
    <button class="row foot" onclick={() => app.run('settings')}>
      <Icon name="sliders" size={15} />
      <span class="grow">Settings</span>
      <span class="hint">{formatKeys(keys.settings)}</span>
    </button>
  </div>
</aside>

<style>
  .sidebar {
    flex: 0 0 260px;
    width: 260px;
    background: var(--panel);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    padding: 14px 10px;
    gap: 18px;
    min-height: 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 8px;
  }
  .logo {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: var(--text);
    color: var(--bg);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
    flex: none;
  }
  .brand-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-weight: 600;
    font-size: 14px;
  }
  .folder {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .collapse {
    margin-left: auto;
    width: 32px;
    height: 32px;
    color: var(--muted);
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border-radius: 6px;
    border: 0;
    background: transparent;
    color: var(--text);
    font-size: 14px;
    text-align: left;
    width: 100%;
  }
  .row:hover {
    background: var(--hover);
  }
  .row.new {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 500;
  }
  .row.new:hover {
    filter: brightness(1.06);
  }
  .row.new .hint {
    color: inherit;
    opacity: 0.85;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .ellipsis {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .hint,
  .age {
    font-size: 12px;
    color: var(--muted);
    flex: none;
  }
  .lists {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
    margin: 0 -4px;
    padding: 0 4px;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .heading {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.02em;
  }
  .row.note {
    padding: 6px 8px;
  }
  .row.note :global(svg) {
    color: var(--muted);
    flex: none;
  }
  .row.note[aria-current='page'] {
    background: var(--active);
    font-weight: 500;
  }
  .row.note[aria-current='page'] :global(svg) {
    color: var(--text);
  }
  .empty {
    margin: 0;
    padding: 2px 8px;
    font-size: 13px;
    color: var(--muted);
  }
  .footer {
    border-top: 1px solid var(--border);
    padding-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .row.foot {
    padding: 7px 8px;
    font-size: 13px;
    color: var(--muted-2);
  }
</style>
