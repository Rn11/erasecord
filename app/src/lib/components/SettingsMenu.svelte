<script lang="ts">
  import { i18n, LANGUAGES, t } from "#lib/i18n.svelte.ts";
  import { theme, THEMES } from "#lib/theme.svelte.ts";
  import LanguagePicker from "./LanguagePicker.svelte";

  let menu: HTMLDetailsElement | undefined = $state();
  // Shown on the button: someone who cannot read the current language still
  // finds where to change it.
  const language = $derived(LANGUAGES.find((l) => l.code === i18n.locale)?.name ?? "");

  function close() {
    if (menu) menu.open = false;
  }

  function onWindowPointerDown(event: PointerEvent) {
    if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) close();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !menu?.open) return;
    close();
    menu.querySelector("summary")?.focus();
  }
</script>

<svelte:window onpointerdown={onWindowPointerDown} onkeydown={onKeydown} />

<details class="settings" bind:this={menu}>
  <summary class="btn ghost small" title={t("settings.label")} aria-label={t("settings.label")}>
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </svg>
    <span lang={i18n.locale}>{language}</span>
  </summary>
  <div class="panel card">
    <div class="group">
      <span class="label small muted">{t("common.language")}</span>
      <LanguagePicker />
    </div>
    <fieldset class="group">
      <legend class="label small muted">{t("theme.label")}</legend>
      <div class="segments">
        {#each THEMES as option (option)}
          <label class:on={theme.choice === option}>
            <input
              type="radio"
              name="theme"
              value={option}
              checked={theme.choice === option}
              onchange={() => theme.set(option)}
            />
            {t(`theme.${option}`)}
          </label>
        {/each}
      </div>
    </fieldset>
  </div>
</details>

<style>
  .settings {
    position: relative;
  }

  summary {
    list-style: none;
    padding: 4px 7px;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .settings[open] summary {
    background: var(--panel-2);
    color: var(--text);
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
  }

  .panel {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    z-index: 50;
    width: max-content;
    min-width: 230px;
    padding: 14px;
    display: grid;
    gap: 14px;
    box-shadow:
      var(--shadow),
      0 12px 32px rgb(0 0 0 / 0.18);
  }

  .group {
    display: grid;
    gap: 6px;
    border: none;
    padding: 0;
    margin: 0;
  }

  .label {
    padding: 0;
    font-weight: 600;
  }

  .segments {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel-2);
  }

  .segments label {
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 13px;
    text-align: center;
    cursor: pointer;
    white-space: nowrap;
    color: var(--muted);
    transition-property: background-color, color;
    transition-duration: 120ms;
  }

  .segments label.on {
    background: var(--panel);
    color: var(--text);
    font-weight: 600;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  }

  .segments input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .segments label:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
