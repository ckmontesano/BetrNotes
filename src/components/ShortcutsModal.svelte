<script lang="ts">
  import { untrack } from 'svelte'
  import { app } from '../lib/app.svelte'
  import { SHORTCUTS, eventToKeys, keyCaps, normalizeKeys, type ShortcutDef } from '../lib/shortcuts'
  import Modal from './Modal.svelte'

  let { customize }: { customize: boolean } = $props()
  let editing = $state(untrack(() => customize))
  let recording = $state<string | null>(null)
  let conflict = $state<string | null>(null)

  const groups = $derived([
    { title: 'NOTES & TABS', items: SHORTCUTS.filter((s) => s.group === 'app' && (editing || app.shortcuts[s.id])) },
    { title: 'FORMATTING', items: SHORTCUTS.filter((s) => s.group === 'format' && (editing || app.shortcuts[s.id])) },
  ])

  function startRecording(s: ShortcutDef) {
    recording = s.id
    conflict = null
    app.recordingShortcut = true
  }

  function stopRecording() {
    recording = null
    app.recordingShortcut = false
  }

  function setKeys(id: string, keys: string) {
    const def = SHORTCUTS.find((s) => s.id === id)!
    const next = { ...app.settings.shortcuts }
    if (normalizeKeys(keys) === normalizeKeys(def.keys)) delete next[id]
    else next[id] = keys
    app.settings.shortcuts = next
  }

  function onRecordKey(e: KeyboardEvent) {
    if (!recording) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return stopRecording()
    if ((e.key === 'Backspace' || e.key === 'Delete') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setKeys(recording, '')
      return stopRecording()
    }
    const keys = eventToKeys(e)
    if (!keys) return // a lone modifier: keep waiting
    if (!/(Mod|Ctrl|Alt)\+/.test(keys) && !/^F\d+$/.test(keys)) {
      conflict = 'Include ⌘, Ctrl or Alt so the shortcut doesn’t clash with typing.'
      return
    }
    const clash = Object.entries(app.shortcuts).find(([id, k]) => id !== recording && k && normalizeKeys(k) === keys)
    if (clash) {
      const other = SHORTCUTS.find((s) => s.id === clash[0])
      conflict = `${keyCaps(keys).join(app.isMac ? '' : '+')} is already used for “${other?.label}”. Pick another, or change that one first.`
      return
    }
    setKeys(recording, keys)
    stopRecording()
  }

  function resetAll() {
    app.settings.shortcuts = {}
    conflict = null
  }

  const customized = (id: string) => id in app.settings.shortcuts
</script>

<svelte:window onkeydowncapture={onRecordKey} />

<Modal label="Keyboard shortcuts" width={editing ? 760 : 640}>
  <div class="wrap">
    <div class="head">
      <div>
        <h1>Keyboard shortcuts</h1>
        <p>{editing ? 'Click a shortcut, then press the new keys. Backspace clears it, Esc cancels.' : 'Shown from the Help menu and in Settings.'}</p>
      </div>
      <div class="head-actions">
        {#if editing}
          {#if Object.keys(app.settings.shortcuts).length}<button class="btn" onclick={resetAll}>Reset all</button>{/if}
        {:else}
          <button class="btn" onclick={() => (editing = true)}>Customize…</button>
        {/if}
        <button class="btn primary" onclick={() => app.closeModal()}>Done</button>
      </div>
    </div>

    {#if conflict}<p class="conflict" role="alert">{conflict}</p>{/if}

    <div class="cols">
      {#each groups as g (g.title)}
        <div class="col">
          <h2>{g.title}</h2>
          {#each g.items as s (s.id)}
            <div class="row">
              <span class="label">{s.label}{#if editing && customized(s.id)}<span class="changed" title="Changed from the default"> •</span>{/if}</span>
              {#if editing}
                <button class="keys edit" class:rec={recording === s.id} onclick={() => startRecording(s)} aria-label={`Change shortcut for ${s.label}`}>
                  {#if recording === s.id}
                    <span class="press">Press keys…</span>
                  {:else if app.shortcuts[s.id]}
                    {#each keyCaps(app.shortcuts[s.id]) as k, i (i)}<kbd>{k}</kbd>{/each}
                  {:else}
                    <span class="none">None</span>
                  {/if}
                </button>
              {:else}
                <span class="keys">{#each keyCaps(app.shortcuts[s.id]) as k, i (i)}<kbd>{k}</kbd>{/each}</span>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
    <p class="foot">
      Markdown typed inline converts as you go: <strong>#</strong>&nbsp;heading, <strong>-</strong>&nbsp;bullet, <strong>[]</strong>&nbsp;checkbox,
      <strong>&gt;</strong>&nbsp;quote, <strong>```</strong>&nbsp;code block.
    </p>
  </div>
</Modal>

<style>
  .wrap {
    padding: 32px 36px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    gap: 16px;
  }
  .head > div:first-child {
    flex: 1;
  }
  .head-actions {
    display: flex;
    gap: 8px;
  }
  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .head p {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--muted);
  }
  .conflict {
    margin: 0;
    padding: 8px 12px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--danger) 12%, var(--bg));
    color: var(--text);
    font-size: 13px;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 32px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.02em;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 40px;
    border-bottom: 1px solid var(--border);
    font-size: 14px;
  }
  .keys {
    display: flex;
    gap: 4px;
  }
  .keys.edit {
    border: 1px dashed transparent;
    background: transparent;
    padding: 3px;
    border-radius: 6px;
    min-height: 32px;
    align-items: center;
  }
  .keys.edit:hover {
    border-color: var(--divider);
  }
  .keys.rec {
    border-color: var(--accent);
    border-style: solid;
  }
  .press {
    font-size: 12px;
    color: var(--accent);
    padding: 0 6px;
  }
  .none {
    font-size: 12px;
    color: var(--muted);
    padding: 0 6px;
  }
  .changed {
    color: var(--accent);
  }
  .foot {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted-2);
  }
</style>
