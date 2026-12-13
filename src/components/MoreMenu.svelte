<script lang="ts">
  import { app, type Tab } from '../lib/app.svelte'
  import { formatKeys } from '../lib/shortcuts'
  import Icon from './Icon.svelte'

  let { tab }: { tab: Tab } = $props()
  let open = $state(false)
  let root: HTMLDivElement | undefined = $state()
  let menu: HTMLDivElement | undefined = $state()

  const revealLabel = $derived(
    app.info?.platform === 'macos' ? 'Reveal in Finder' : app.info?.platform === 'windows' ? 'Show in File Explorer' : 'Show in File Manager',
  )

  const items = $derived([
    { id: 'rename', label: 'Rename', icon: 'pencil', run: () => app.run('renameNote') },
    { id: 'reveal', label: revealLabel, icon: 'reveal', run: () => app.run('revealNote') },
    { id: 'copy', label: 'Copy file path', icon: 'copy', run: copyPath },
    { id: 'shortcuts', label: 'Keyboard shortcuts', icon: 'keyboard', run: () => app.run('showShortcuts'), keys: app.shortcuts.showShortcuts },
    { id: 'delete', label: 'Delete note…', icon: 'trash', run: () => app.run('deleteNote'), danger: true },
  ])

  async function copyPath() {
    if (!tab.path) return
    try {
      await navigator.clipboard.writeText(app.absPath(tab.path))
      app.showToast('Copied the file path')
    } catch {
      app.showToast(app.absPath(tab.path))
    }
  }

  function toggle() {
    open = !open
    if (open) queueMicrotask(() => menu?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus())
  }

  function choose(run: () => void) {
    open = false
    run()
  }

  function onKey(e: KeyboardEvent) {
    if (!open) return
    const els = [...(menu?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      open = false
      root?.querySelector<HTMLButtonElement>('.icon-btn')?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus()
    }
  }

  function onWindowClick(e: MouseEvent) {
    if (open && root && !root.contains(e.target as Node)) open = false
  }
</script>

<svelte:window onclick={onWindowClick} />

<div class="more" bind:this={root} onkeydown={onKey} role="presentation">
  <button class="icon-btn" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={open} onclick={toggle}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
      ><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>
  </button>
  {#if open}
    <div class="menu" role="menu" bind:this={menu}>
      {#each items as item (item.id)}
        <button role="menuitem" class:danger={item.danger} onclick={() => choose(item.run)}>
          <Icon name={item.icon} size={15} />
          <span class="grow">{item.label}</span>
          {#if item.keys}<span class="keys">{formatKeys(item.keys)}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .more {
    position: relative;
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    min-width: 220px;
    padding: 4px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow);
    z-index: 20;
    display: flex;
    flex-direction: column;
  }
  [role='menuitem'] {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 34px;
    padding: 0 10px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    font-size: 13px;
    text-align: left;
    color: var(--text);
  }
  [role='menuitem']:hover,
  [role='menuitem']:focus-visible {
    background: var(--hover);
    outline: none;
  }
  [role='menuitem'].danger {
    color: var(--danger);
  }
  .grow {
    flex: 1;
  }
  .keys {
    font-size: 12px;
    color: var(--muted);
  }
</style>
