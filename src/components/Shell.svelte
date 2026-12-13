<script lang="ts">
  import { app } from '../lib/app.svelte'
  import Sidebar from './Sidebar.svelte'
  import TabBar from './TabBar.svelte'
  import NoteView from './NoteView.svelte'
  import Picker from './Picker.svelte'
</script>

<div class="shell">
  {#if !app.settings.session.sidebarCollapsed}
    <Sidebar />
  {/if}
  <main>
    <TabBar />
    <!-- Every tab stays mounted (hidden when inactive) so undo history survives tab switches. -->
    {#each app.tabs as tab (tab.id)}
      <div class="tab-panel" role="tabpanel" id={`panel-${tab.id}`} hidden={tab.id !== app.activeId}>
        {#if tab.path}
          {#key tab.epoch}
            <NoteView {tab} active={tab.id === app.activeId} />
          {/key}
        {:else}
          <Picker {tab} active={tab.id === app.activeId} />
        {/if}
      </div>
    {/each}
  </main>
</div>

<style>
  .shell {
    display: flex;
    height: 100%;
    background: var(--bg);
  }
  main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .tab-panel {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .tab-panel[hidden] {
    display: none;
  }
</style>
