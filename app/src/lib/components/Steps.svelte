<script lang="ts">
  import { t } from "#lib/i18n.svelte.ts";

  /** Where a clean-up stands: choosing (1), checking the count (2), deleting (3). */
  let { current }: { current: 1 | 2 | 3 } = $props();

  const steps = [
    { n: 1, label: () => t("steps.choose") },
    { n: 2, label: () => t("steps.check") },
    { n: 3, label: () => t("steps.delete") },
  ];
</script>

<ol class="steps small" aria-label={t("steps.label")}>
  {#each steps as step (step.n)}
    <li class:done={step.n < current} class:current={step.n === current} aria-current={step.n === current ? "step" : undefined}>
      <span class="dot num" aria-hidden="true">{step.n < current ? "✓" : step.n}</span>
      <span>{step.label()}</span>
    </li>
  {/each}
</ol>

<style>
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--muted);
  }

  li {
    display: flex;
    align-items: center;
    gap: 7px;
    white-space: nowrap;
  }

  /* The line to the next step. */
  li:not(:last-child)::after {
    content: "";
    width: 28px;
    height: 1px;
    margin-left: 3px;
    background: var(--border);
  }

  li.done::after {
    background: var(--accent);
  }

  .dot {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: inline-grid;
    place-items: center;
    font-size: 11px;
    font-weight: 700;
    border: 1px solid var(--border);
    background: var(--panel);
  }

  li.current {
    color: var(--text);
    font-weight: 600;
  }

  li.current .dot {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
  }

  li.done .dot {
    border-color: var(--accent);
    color: var(--accent);
  }

  @media (max-width: 860px) {
    li:not(.current) span:last-child {
      display: none;
    }
  }
</style>
