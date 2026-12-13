<script lang="ts">
  let { label, hint = '', checked = $bindable(), compact = false }: { label: string; hint?: string; checked: boolean; compact?: boolean } = $props()
</script>

<div class="row" class:compact>
  <div class="text">
    <span class="label">{label}</span>
    {#if hint}<span class="hint">{hint}</span>{/if}
  </div>
  <button class="switch" role="switch" aria-checked={checked} aria-label={label} onclick={() => (checked = !checked)}><span></span></button>
</div>

<style>
  .row {
    padding: 16px 0;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .row.compact {
    padding: 12px 0;
  }
  .text {
    flex: 1;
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
</style>
