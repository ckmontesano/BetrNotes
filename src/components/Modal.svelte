<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { app } from '../lib/app.svelte'

  let { label, width = 640, children }: { label: string; width?: number; children: Snippet } = $props()
  let box: HTMLDivElement
  let restore: HTMLElement | null = null

  onMount(() => {
    restore = document.activeElement as HTMLElement | null
    const first = box.querySelector<HTMLElement>('[autofocus], input, button, [tabindex="0"]')
    first?.focus()
    return () => restore?.focus?.()
  })

  // Keep Tab inside the dialog.
  function trap(e: KeyboardEvent) {
    if (e.key !== 'Tab') return
    const els = [...box.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]')].filter(
      (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
    )
    if (!els.length) return
    const first = els[0]
    const last = els[els.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && app.closeModal()}>
  <div class="box" role="dialog" aria-modal="true" aria-label={label} style:max-width={`${width}px`} bind:this={box} onkeydown={trap} tabindex="-1">
    {@render children()}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.32);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 10vh 24px 24px;
    z-index: 50;
  }
  .box {
    width: 100%;
    max-height: 80vh;
    overflow: auto;
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--shadow);
    outline: none;
  }
</style>
