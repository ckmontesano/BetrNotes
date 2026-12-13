<script lang="ts">
  import { onMount } from 'svelte'
  import { app } from '../lib/app.svelte'
  import { api } from '../lib/api'
  import { ACCENTS, THEME_PREVIEWS, accentColor } from '../lib/theme'
  import { keyCaps } from '../lib/shortcuts'
  import Toggle from './Toggle.svelte'

  // The setup flow edits app.settings directly (so the theme previews live);
  // nothing is written to disk until it finishes or is skipped.
  const s = app.settings
  let step = $state(0)
  let folderChoice = $state<'default' | 'other'>('default')
  let otherFolder = $state<string | null>(null)
  let otherCount = $state<number | null>(null)
  let busy = $state(false)
  let heading: HTMLElement | undefined = $state()

  onMount(() => {
    s.onboarding.starterNote = true
    s.notesFolder = app.info?.defaultNotesFolder ?? s.notesFolder
  })

  $effect(() => {
    void step
    queueMicrotask(() => heading?.focus())
  })

  async function pickOther() {
    const picked = await api.pickFolder('Choose a folder of Markdown notes')
    if (!picked) {
      if (!otherFolder) folderChoice = 'default'
      return
    }
    otherFolder = await api.displayPath(picked)
    otherCount = await api.countMarkdown(picked)
    folderChoice = 'other'
  }

  function chooseFolder(id: 'default' | 'other') {
    if (id === 'other' && !otherFolder) {
      pickOther()
      return
    }
    folderChoice = id
  }

  $effect(() => {
    s.notesFolder = folderChoice === 'other' && otherFolder ? otherFolder : (app.info?.defaultNotesFolder ?? '~/Documents/BetrNotes')
  })

  async function finish() {
    if (busy) return
    busy = true
    await app.completeOnboarding($state.snapshot(app.settings) as typeof app.settings)
    busy = false
  }

  const json = $derived(JSON.stringify({ ...s, onboarding: { ...s.onboarding, completed: true } }, null, 2))
  const nextLabel = $derived(step === 0 ? 'Get started' : step === 3 ? 'Finish setup' : 'Continue')
  const cap = (k: string) => keyCaps(k)
</script>

<div class="welcome">
  <div class="card" role="dialog" aria-labelledby="welcome-title" aria-modal="false">
    <div class="top">
      <div class="logo" aria-hidden="true">B</div>
      <span class="name">BetrNotes</span>
      {#if step > 0}
        <div class="progress">
          <span>Step {Math.min(step, 4)} of 4</span>
          <div class="dots" aria-hidden="true">
            {#each [1, 2, 3, 4] as i (i)}<span class="dot" class:on={i <= step}></span>{/each}
          </div>
          {#if step < 4}<button class="link" onclick={finish}>Skip setup</button>{/if}
        </div>
      {/if}
    </div>

    {#if step === 0}
      <div class="body intro">
        <h1 id="welcome-title" tabindex="-1" bind:this={heading}>Welcome to BetrNotes</h1>
        <p>
          Your notes are plain Markdown files in a folder on your computer. Open them in any editor, back them up or sync them however you like.
          Setup takes under a minute, or skip it and start with the defaults. You can change everything later in Settings.
        </p>
      </div>
    {:else if step === 1}
      <div class="body">
        <div class="titles">
          <h1 id="welcome-title" tabindex="-1" bind:this={heading}>Where should your notes live?</h1>
          <p>Each note is saved as a .md file in this folder.</p>
        </div>
        <div class="choices" role="radiogroup" aria-label="Notes folder">
          <button role="radio" aria-checked={folderChoice === 'default'} class="choice" onclick={() => chooseFolder('default')}>
            <span class="radio" aria-hidden="true"><span></span></span>
            <span class="ctext">
              <span class="ct">Create {app.info?.defaultNotesFolder ?? '~/Documents/BetrNotes'}</span>
              <span class="cd">Recommended. A new, empty folder.</span>
            </span>
          </button>
          <button role="radio" aria-checked={folderChoice === 'other'} class="choice" onclick={() => chooseFolder('other')}>
            <span class="radio" aria-hidden="true"><span></span></span>
            <span class="ctext">
              <span class="ct">Use a folder I already have</span>
              {#if otherFolder}
                <span class="cd mono">{otherFolder} · {otherCount} .md {otherCount === 1 ? 'file' : 'files'} found</span>
              {:else}
                <span class="cd">Pick any folder of Markdown files.</span>
              {/if}
            </span>
          </button>
          {#if otherFolder}
            <button class="link change" onclick={pickOther}>Change folder…</button>
          {/if}
        </div>
        <p class="note">
          Wherever your notes live, your preferences are always saved in <code class="mono">{app.info?.settingsPath ?? '~/Documents/BetrNotes/.settings.json'}</code>.
        </p>
      </div>
    {:else if step === 2}
      <div class="body">
        <div class="titles">
          <h1 id="welcome-title" tabindex="-1" bind:this={heading}>Pick a look</h1>
          <p>You can change this any time in Settings ({keyCaps(app.shortcuts.settings).join(app.isMac ? '' : '+')}).</p>
        </div>
        <div class="themes" role="radiogroup" aria-label="Theme">
          {#each THEME_PREVIEWS as th (th.id)}
            <button role="radio" aria-checked={s.appearance.theme === th.id} class="theme" onclick={() => (s.appearance.theme = th.id)}>
              <div class="preview" aria-hidden="true">
                <div style:background={th.side} class="pside"></div>
                <div style:background={th.main} class="pmain">
                  <div style:background={th.ink} style:width="60%" class="pline big"></div>
                  <div style:background={th.line} style:width="90%" class="pline"></div>
                  <div style:background="var(--accent)" style:width="40%" class="pline"></div>
                </div>
              </div>
              <span>{th.label}</span>
            </button>
          {/each}
        </div>
        <div class="accent-row">
          <span class="label">Accent color</span>
          <div class="accents" role="radiogroup" aria-label="Accent color">
            {#each ACCENTS as [id, label] (id)}
              {@const c = accentColor(id, app.dark)}
              <button role="radio" aria-checked={s.appearance.accent === id} aria-label={label} title={label} class="swatch" style:background={c} style:--ring={c} onclick={() => (s.appearance.accent = id)}></button>
            {/each}
          </div>
        </div>
      </div>
    {:else if step === 3}
      <div class="body">
        <div class="titles">
          <h1 id="welcome-title" tabindex="-1" bind:this={heading}>How you like to write</h1>
          <p>Sensible defaults are on. Turn off anything you don't want.</p>
        </div>
        <div class="toggles">
          <Toggle compact label="Markdown shortcuts" hint="Typing # , - , [] or > turns into formatting." bind:checked={s.editor.markdownShortcuts} />
          <Toggle compact label="Reopen tabs on launch" hint="Pick up where you left off." bind:checked={s.session.reopenTabs} />
          <Toggle compact label="Spellcheck" hint="Underline misspelled words." bind:checked={s.editor.spellcheck} />
          <Toggle compact label="Add a Getting started note" hint="A short tour you can delete any time." bind:checked={s.onboarding.starterNote} />
        </div>
        <div class="kbds">
          {#each [['newNote', 'new note'], ['newTab', 'find a note'], ['nextTab', 'next tab'], ['toggleSidebar', 'hide sidebar']] as [id, label] (id)}
            <span>{#each cap(app.shortcuts[id]) as c, ci (ci)}<kbd>{c}</kbd>{/each} {label}</span>
          {/each}
        </div>
      </div>
    {:else}
      <div class="body">
        <div class="titles">
          <h1 id="welcome-title" tabindex="-1" bind:this={heading}>You're all set</h1>
          <p>Saving to <code class="mono strong">{app.info?.settingsPath}</code></p>
        </div>
        <pre aria-label=".settings.json contents" class="json mono">{json}</pre>
      </div>
    {/if}

    <div class="footer">
      {#if step > 0}<button class="btn lg" onclick={() => step--}>Back</button>{/if}
      <div class="right">
        {#if step === 0}<button class="btn lg" onclick={finish} disabled={busy}>Skip and use defaults</button>{/if}
        {#if step < 4}
          <button class="btn lg primary" onclick={() => step++}>{nextLabel}</button>
        {:else}
          <button class="btn lg primary" onclick={finish} disabled={busy}>Open BetrNotes</button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .welcome {
    height: 100%;
    overflow-y: auto;
    padding: 64px 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--panel);
  }
  .card {
    width: 100%;
    max-width: 640px;
    margin: auto;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--shadow);
    padding: 40px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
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
  }
  .name {
    font-weight: 600;
    font-size: 14px;
  }
  .progress {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    color: var(--muted);
  }
  .dots {
    display: flex;
    gap: 4px;
  }
  .dot {
    width: 18px;
    height: 4px;
    border-radius: 2px;
    background: var(--border);
  }
  .dot.on {
    background: var(--accent);
  }
  .link {
    border: 0;
    background: none;
    padding: 6px 2px;
    color: var(--muted);
    font-size: 13px;
    text-decoration: underline;
  }
  .link.change {
    align-self: flex-start;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .intro {
    gap: 14px;
    padding: 12px 0 8px;
  }
  .intro h1 {
    font-size: 36px;
    line-height: 1.15;
  }
  .intro p {
    margin: 0;
    font-size: 16px;
    line-height: 1.6;
    color: var(--muted);
  }
  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
    outline: none;
  }
  .titles {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .titles p {
    margin: 0;
    font-size: 14px;
    color: var(--muted);
  }
  .choices {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .choice {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px;
    border-radius: 10px;
    border: 2px solid var(--border);
    background: var(--bg);
    text-align: left;
  }
  .choice[aria-checked='true'] {
    border-color: var(--accent);
  }
  .radio {
    width: 18px;
    height: 18px;
    margin-top: 1px;
    border-radius: 9px;
    border: 2px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .radio span {
    width: 8px;
    height: 8px;
    border-radius: 4px;
  }
  .choice[aria-checked='true'] .radio {
    border-color: var(--accent);
  }
  .choice[aria-checked='true'] .radio span {
    background: var(--accent);
  }
  .ctext {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .ct {
    font-size: 14px;
    font-weight: 600;
  }
  .cd {
    font-size: 13px;
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .note {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted);
  }
  .note code {
    font-size: 12px;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .theme {
    padding: 8px;
    border-radius: 10px;
    border: 2px solid var(--border);
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 8px;
    text-align: left;
    font-size: 13px;
    font-weight: 500;
  }
  .theme[aria-checked='true'] {
    border-color: var(--accent);
  }
  .preview {
    height: 72px;
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    border: 1px solid var(--border);
  }
  .pside {
    width: 30%;
  }
  .pmain {
    flex: 1;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pline {
    height: 4px;
    border-radius: 2px;
  }
  .pline.big {
    height: 7px;
  }
  .accent-row {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }
  .label {
    font-size: 14px;
    font-weight: 500;
    flex: 1;
  }
  .accents {
    display: flex;
    gap: 10px;
  }
  .swatch {
    width: 30px;
    height: 30px;
    border-radius: 15px;
    border: 0;
  }
  .swatch[aria-checked='true'] {
    box-shadow:
      0 0 0 2px var(--bg),
      0 0 0 4px var(--ring);
  }
  .toggles {
    display: flex;
    flex-direction: column;
  }
  .kbds {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    font-size: 13px;
    color: var(--muted);
  }
  .kbds span {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .kbds kbd {
    margin-right: -2px;
  }
  .strong {
    color: var(--text);
    font-size: 13px;
  }
  .json {
    margin: 0;
    padding: 16px;
    max-height: 300px;
    overflow: auto;
    border-radius: 10px;
    background: var(--panel);
    border: 1px solid var(--border);
    font-size: 12px;
    line-height: 1.6;
    white-space: pre;
  }
  .footer {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .right {
    margin-left: auto;
    display: flex;
    gap: 10px;
  }
</style>
