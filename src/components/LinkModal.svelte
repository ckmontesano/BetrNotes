<script lang="ts">
  import { untrack } from 'svelte'
  import { app, type Modal as ModalState } from '../lib/app.svelte'
  import Modal from './Modal.svelte'

  let { modal }: { modal: Extract<ModalState, { kind: 'link' }> } = $props()
  // The fields start from the modal's values, then belong to the form.
  let href = $state(untrack(() => modal.href))
  let text = $state(untrack(() => modal.text))

  function submit(e: SubmitEvent) {
    e.preventDefault()
    app.applyLink(modal.tabId, href, modal.hasSelection ? '' : text)
  }
</script>

<Modal label="Link" width={460}>
  <form class="wrap" onsubmit={submit}>
    <h1>{modal.href ? 'Edit link' : 'Add link'}</h1>
    <label>
      <span>Address</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={href} autofocus placeholder="https://example.com or Other note.md" spellcheck="false" autocomplete="off" />
    </label>
    {#if !modal.hasSelection}
      <label>
        <span>Text</span>
        <input bind:value={text} placeholder="Shown in the note (defaults to the address)" />
      </label>
    {/if}
    <p class="hint">Link to another note with its file name, like <code class="mono">Reading%20list.md</code>. {app.isMac ? '⌘' : 'Ctrl'}-click a link to open it.</p>
    <div class="actions">
      {#if modal.href}<button type="button" class="btn" onclick={() => app.applyLink(modal.tabId, '', '')}>Remove link</button>{/if}
      <span class="grow"></span>
      <button type="button" class="btn" onclick={() => app.closeModal()}>Cancel</button>
      <button type="submit" class="btn primary" disabled={!href.trim()}>{modal.href ? 'Update' : 'Add link'}</button>
    </div>
  </form>
</Modal>

<style>
  .wrap {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
    font-weight: 500;
  }
  input {
    height: 38px;
    padding: 0 12px;
    border: 1px solid var(--divider);
    border-radius: 6px;
    background: var(--bg);
    font-size: 14px;
    outline: none;
  }
  input:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .grow {
    flex: 1;
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
