<script lang="ts" generics="T extends string | number">
  let { label, value = $bindable(), options }: { label: string; value: T; options: [T, string][] } = $props()

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const i = options.findIndex(([v]) => v === value)
    const next = options[(i + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length]
    value = next[0]
    ;(e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`[data-i="${options.indexOf(next)}"]`)?.focus()
  }
</script>

<div class="seg" role="radiogroup" aria-label={label} tabindex="-1" onkeydown={onKey}>
  {#each options as [v, text], i (v)}
    <button role="radio" data-i={i} aria-checked={value === v} tabindex={value === v ? 0 : -1} onclick={() => (value = v)}>{text}</button>
  {/each}
</div>
