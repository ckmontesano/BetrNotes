<script lang="ts">
  import { onMount } from 'svelte'
  import { app } from './lib/app.svelte'
  import Shell from './components/Shell.svelte'
  import Welcome from './components/Welcome.svelte'
  import SettingsScreen from './components/Settings.svelte'
  import ShortcutsModal from './components/ShortcutsModal.svelte'
  import LinkModal from './components/LinkModal.svelte'
  import ConfirmModal from './components/ConfirmModal.svelte'

  onMount(() => {
    app.init()
  })
</script>

{#if app.startupError}
  <div class="startup-error" role="alert">
    <h1>BetrNotes couldn’t start</h1>
    <p>{app.startupError}</p>
  </div>
{:else if app.screen === 'welcome'}
  <Welcome />
{:else if app.screen === 'main' || app.screen === 'settings'}
  <!-- The shell stays mounted under Settings so editors keep their state. -->
  <div class="screen" hidden={app.screen !== 'main'}><Shell /></div>
  {#if app.screen === 'settings'}<SettingsScreen />{/if}
{/if}

{#if app.modal?.kind === 'shortcuts'}
  <ShortcutsModal customize={app.modal.customize} />
{:else if app.modal?.kind === 'link'}
  <LinkModal modal={app.modal} />
{:else if app.modal?.kind === 'confirm'}
  <ConfirmModal modal={app.modal} />
{/if}

{#if app.toast}
  <div class="toast" role="status">{app.toast.text}</div>
{/if}

<style>
  .screen {
    height: 100%;
  }
  .screen[hidden] {
    display: none;
  }
  .startup-error {
    max-width: 560px;
    margin: 15vh auto;
    padding: 0 24px;
  }
  .startup-error h1 {
    font-size: 22px;
  }
  .startup-error p {
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 13px;
    white-space: pre-wrap;
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    max-width: min(560px, calc(100vw - 48px));
    padding: 10px 16px;
    border-radius: 8px;
    background: var(--text);
    color: var(--bg);
    font-size: 13px;
    box-shadow: var(--shadow);
    z-index: 100;
  }
</style>
