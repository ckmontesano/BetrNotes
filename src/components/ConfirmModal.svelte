<script lang="ts">
  import { app, type Modal as ModalState } from '../lib/app.svelte'
  import Modal from './Modal.svelte'

  let { modal }: { modal: Extract<ModalState, { kind: 'confirm' }> } = $props()

  function answer(ok: boolean) {
    // `modal` is a live prop; it becomes null as soon as app.modal is cleared.
    const resolve = modal.resolve
    app.modal = null
    resolve(ok)
  }
</script>

<Modal label={modal.title} width={440}>
  <div class="wrap">
    <h1>{modal.title}</h1>
    <p>{modal.message}</p>
    <div class="actions">
      <!-- svelte-ignore a11y_autofocus -->
      <button class="btn" autofocus onclick={() => answer(false)}>Cancel</button>
      <button class={modal.danger ? 'btn danger' : 'btn primary'} onclick={() => answer(true)}>{modal.ok}</button>
    </div>
  </div>
</Modal>

<style>
  .wrap {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h1 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
  p {
    margin: 0 0 8px;
    font-size: 14px;
    line-height: 1.5;
    color: var(--muted-2);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
