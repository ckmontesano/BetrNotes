<script lang="ts">
  import { app, REPO_URL } from '../lib/app.svelte'
  import { api } from '../lib/api'
  import { ACCENTS, THEME_PREVIEWS, accentColor } from '../lib/theme'
  import { formatKeys } from '../lib/shortcuts'
  import Icon from './Icon.svelte'
  import Segmented from './Segmented.svelte'
  import Toggle from './Toggle.svelte'

  const s = app.settings
  const sections = [
    ['appearance', 'Appearance'],
    ['editor', 'Editor'],
    ['files', 'Notes & files'],
    ['printing', 'Printing'],
    ['shortcuts', 'Keyboard shortcuts'],
    ['about', 'About'],
  ] as const
  let current = $state<string>('appearance')
  let scroller: HTMLElement | undefined = $state()

  const trashName = $derived(app.info?.platform === 'windows' ? 'Recycle Bin' : app.info?.platform === 'macos' ? 'macOS Trash' : 'Trash')

  function jump(id: string) {
    current = id
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function onScroll() {
    if (!scroller) return
    const top = scroller.getBoundingClientRect().top
    let best: string = sections[0][0]
    for (const [id] of sections) {
      const el = document.getElementById(`settings-${id}`)
      if (el && el.getBoundingClientRect().top - top < 120) best = id
    }
    current = best
  }

  async function changeFolder() {
    const picked = await api.pickFolder('Choose your notes folder')
    if (!picked) return
    s.notesFolder = await api.displayPath(picked)
  }

  async function changeAttachments() {
    const picked = await api.pickFolder('Choose where pasted images are saved')
    if (!picked) return
    const root = (app.info?.notesRoot ?? '').replace(/\\/g, '/').replace(/\/$/, '')
    const p = picked.replace(/\\/g, '/')
    if (!p.startsWith(root + '/')) {
      app.showToast('Pick a folder inside your notes folder, so links to images keep working.')
      return
    }
    s.files.attachmentsFolder = p.slice(root.length + 1)
  }

  function onKeydown(e: KeyboardEvent) {
    // An Escape that already closed a dialog shouldn't also leave Settings.
    if (e.key === 'Escape' && !app.modal && !e.defaultPrevented) {
      e.preventDefault()
      app.screen = 'main'
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="settings">
  <aside>
    <button class="back" onclick={() => (app.screen = 'main')}>
      <Icon name="chevronLeft" size={15} stroke={2} />
      Back to notes
    </button>
    <h1>Settings</h1>
    <nav aria-label="Settings sections">
      {#each sections as [id, label] (id)}
        <a href={`#settings-${id}`} aria-current={current === id ? 'true' : undefined} onclick={(e) => (e.preventDefault(), jump(id))}>{label}</a>
      {/each}
    </nav>
  </aside>

  <main bind:this={scroller} onscroll={onScroll}>
    <div class="inner">
      <section id="settings-appearance">
        <h2>Appearance</h2>
        <p class="desc">How BetrNotes looks. Changes apply right away.</p>

        <div class="row col">
          <div class="label">Theme</div>
          <div class="themes" role="radiogroup" aria-label="Theme">
            {#each THEME_PREVIEWS as th (th.id)}
              <button role="radio" aria-checked={s.appearance.theme === th.id} class="theme" onclick={() => (s.appearance.theme = th.id)}>
                <div class="preview" aria-hidden="true">
                  <div style:background={th.side} class="pside"></div>
                  <div style:background={th.main} class="pmain">
                    <div style:background={th.ink} style:width="60%" class="pline big"></div>
                    <div style:background={th.line} style:width="90%" class="pline"></div>
                    <div style:background={th.line} style:width="75%" class="pline"></div>
                    <div style:background="var(--accent)" style:width="40%" class="pline"></div>
                  </div>
                </div>
                <span>{th.label}</span>
              </button>
            {/each}
          </div>
        </div>

        <div class="row">
          <div class="text">
            <span class="label">Accent color</span>
            <span class="hint">Buttons, links, selection and checkboxes.</span>
          </div>
          <div class="accents" role="radiogroup" aria-label="Accent color">
            {#each ACCENTS as [id, label] (id)}
              {@const c = accentColor(id, app.dark)}
              <button
                role="radio"
                aria-checked={s.appearance.accent === id}
                aria-label={label}
                title={label}
                class="swatch"
                style:background={c}
                style:--ring={c}
                onclick={() => (s.appearance.accent = id)}></button>
            {/each}
          </div>
        </div>

        <div class="row">
          <div class="text"><span class="label">Interface size</span><span class="hint">Scales the sidebar, tabs and toolbar.</span></div>
          <Segmented label="Interface size" bind:value={s.appearance.interfaceSize} options={[['small', 'Small'], ['default', 'Default'], ['large', 'Large']]} />
        </div>
        <div class="row">
          <div class="text"><span class="label">Note font</span><span class="hint">Typeface for note text. Code always uses mono.</span></div>
          <Segmented label="Note font" bind:value={s.appearance.noteFont} options={[['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']]} />
        </div>
        <div class="row">
          <div class="text"><span class="label">Note width</span><span class="hint">How wide text runs in the editor.</span></div>
          <Segmented label="Note width" bind:value={s.appearance.noteWidth} options={[['narrow', 'Narrow'], ['wide', 'Wide'], ['full', 'Full']]} />
        </div>
      </section>

      <section id="settings-editor">
        <h2>Editor</h2>
        <p class="desc">Writing and formatting behavior.</p>
        <div class="row">
          <div class="text"><span class="label">Open notes in</span><span class="hint">Rich shows formatting; Markdown shows the raw file.</span></div>
          <Segmented label="Open notes in" bind:value={s.editor.defaultView} options={[['rich', 'Rich'], ['markdown', 'Markdown']]} />
        </div>
        <Toggle label="Markdown shortcuts" hint="Typing # , - , [] or > turns into formatting." bind:checked={s.editor.markdownShortcuts} />
        <Toggle label="Spellcheck" hint="Underline misspelled words." bind:checked={s.editor.spellcheck} />
        <Toggle label="Smart quotes and dashes" hint="Replace straight quotes and -- as you type." bind:checked={s.editor.smartQuotes} />
        <Toggle label="Show word count" hint="Under each note title." bind:checked={s.editor.showWordCount} />
      </section>

      <section id="settings-files">
        <h2>Notes & files</h2>
        <p class="desc">Where notes live. Settings always save to {app.info?.settingsPath ?? '~/Documents/BetrNotes/.settings.json'}.</p>
        <div class="row">
          <div class="text"><span class="label">Notes folder</span><span class="hint">Every .md file in here shows up as a note.</span></div>
          <div class="path">
            <code class="mono">{s.notesFolder}</code>
            <button class="btn" onclick={changeFolder}>Change…</button>
          </div>
        </div>
        <div class="row">
          <div class="text"><span class="label">New note file name</span><span class="hint">Used when a note is first saved.</span></div>
          <Segmented label="New note file name" bind:value={s.files.newNoteName} options={[['title', 'Title.md'], ['dateTitle', 'Date Title.md']]} />
        </div>
        <div class="row">
          <div class="text"><span class="label">Attachments</span><span class="hint">Where pasted images are saved.</span></div>
          <div class="path">
            <code class="mono">{s.files.attachmentsFolder}/</code>
            <button class="btn" onclick={changeAttachments}>Change…</button>
          </div>
        </div>
        <div class="row">
          <div class="text"><span class="label">Recents to show</span><span class="hint">Number of notes in the sidebar.</span></div>
          <Segmented label="Recents to show" bind:value={s.files.recentsCount} options={[[5, '5'], [10, '10'], [20, '20']]} />
        </div>
        <Toggle label="Reopen tabs on launch" hint="Restore the tabs you had open." bind:checked={s.session.reopenTabs} />
        <Toggle label="Watch for outside changes" hint="Reload notes edited in other apps." bind:checked={s.files.watchChanges} />
        <Toggle label="Delete to Trash" hint={`Deleted notes go to the ${trashName}, not straight away.`} bind:checked={s.files.deleteToTrash} />
        <Toggle label="Show hidden files" hint="Include files and folders starting with a dot." bind:checked={s.files.showHidden} />
      </section>

      <section id="settings-printing">
        <h2>Printing</h2>
        <p class="desc">What {formatKeys(app.shortcuts.print)} puts on the page.</p>
        <div class="row">
          <div class="text"><span class="label">Paper size</span><span class="hint">Default for the print dialog.</span></div>
          <Segmented label="Paper size" bind:value={s.printing.paper} options={[['letter', 'Letter'], ['a4', 'A4']]} />
        </div>
        <Toggle label="File path and date" hint="Under the note title." bind:checked={s.printing.pathAndDate} />
        <Toggle label="Page numbers" hint="In the page footer." bind:checked={s.printing.pageNumbers} />
        <Toggle label="Show link addresses" hint="Print links with their address after them." bind:checked={s.printing.linkAddresses} />
      </section>

      <section id="settings-shortcuts">
        <h2>Keyboard shortcuts</h2>
        <p class="desc">
          {formatKeys(app.shortcuts.nextTab)} and {formatKeys(app.shortcuts.prevTab)} switch tabs; {formatKeys(app.shortcuts.toggleSidebar)} hides the sidebar.
        </p>
        <div class="row">
          <div class="text"><span class="label">All shortcuts</span><span class="hint">See every shortcut and change any of them.</span></div>
          <button class="btn" onclick={() => (app.modal = { kind: 'shortcuts', customize: true })}>Customize…</button>
        </div>
      </section>

      <section id="settings-about">
        <h2>About</h2>
        <p class="desc">BetrNotes {app.info?.version ?? ''} · Open source.</p>
        <Toggle label="Check for updates automatically" hint="Looks for a new release once a day." bind:checked={s.updates.autoCheck} />
        {#if REPO_URL}
          <div class="row">
            <div class="text"><span class="label">Source code and issues</span><span class="hint">Report a bug or contribute.</span></div>
            <button class="btn" onclick={() => api.openUrl(REPO_URL)}>Open repository</button>
          </div>
        {/if}
      </section>
    </div>
  </main>
</div>

<style>
  .settings {
    position: fixed;
    inset: 0;
    display: flex;
    background: var(--bg);
    color: var(--text);
  }
  aside {
    flex: 0 0 240px;
    background: var(--panel);
    border-right: 1px solid var(--border);
    padding: 20px 12px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .back {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border: 0;
    background: transparent;
    font-size: 13px;
    color: var(--muted);
    border-radius: 6px;
    text-align: left;
  }
  .back:hover {
    background: var(--hover);
  }
  h1 {
    margin: 0;
    padding: 0 8px;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  nav a {
    padding: 8px;
    border-radius: 6px;
    font-size: 14px;
    text-decoration: none;
    color: var(--muted);
  }
  nav a:hover {
    background: var(--hover);
  }
  nav a[aria-current='true'] {
    color: var(--text);
    background: var(--active);
    font-weight: 500;
  }
  main {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    padding: 48px 32px 72px;
  }
  .inner {
    max-width: 720px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 48px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    scroll-margin-top: 24px;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 600;
  }
  .desc {
    margin: 0 0 16px;
    font-size: 14px;
    color: var(--muted);
  }
  .row {
    padding: 16px 0;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }
  .row.col {
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
  }
  .text {
    flex: 1 1 260px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .label {
    font-size: 14px;
    font-weight: 500;
  }
  .hint {
    font-size: 13px;
    color: var(--muted);
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }
  .theme {
    padding: 10px;
    border-radius: 10px;
    border: 2px solid var(--border);
    background: var(--bg);
    display: flex;
    flex-direction: column;
    gap: 10px;
    text-align: left;
    font-size: 14px;
    font-weight: 500;
  }
  .theme[aria-checked='true'] {
    border-color: var(--accent);
  }
  .preview {
    height: 88px;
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
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .pline {
    height: 5px;
    border-radius: 3px;
  }
  .pline.big {
    height: 8px;
    border-radius: 4px;
  }
  .accents {
    display: flex;
    gap: 10px;
  }
  .swatch {
    width: 32px;
    height: 32px;
    border-radius: 16px;
    border: 0;
  }
  .swatch[aria-checked='true'] {
    box-shadow:
      0 0 0 2px var(--bg),
      0 0 0 4px var(--ring);
  }
  .path {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .path code {
    font-size: 13px;
    padding: 8px 12px;
    border-radius: 6px;
    background: var(--seg);
    border: 1px solid var(--border);
    max-width: 320px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
