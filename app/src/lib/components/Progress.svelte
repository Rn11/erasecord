<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { api } from "#lib/api.ts";
  import { describePlaces, formatDuration, targetLabel } from "#lib/format.ts";
  import { i18n, num, t } from "#lib/i18n.svelte.ts";
  import { dateTimeFormat } from "#lib/intl.ts";
  import { activeMs, processed, type RunState } from "#lib/run.ts";
  import { revealItemInDir } from "@tauri-apps/plugin-opener";
  import type { Filter, PassphraseInput } from "#lib/types.ts";
  import Avatar from "./Avatar.svelte";
  import ConfirmDelete from "./ConfirmDelete.svelte";
  import ExportPanel from "./ExportPanel.svelte";
  import StatusLine from "./StatusLine.svelte";

  let {
    run,
    filter,
    backupPassphrase = null,
    onDeleteNow,
    onPause,
    onResume,
    onStop,
    onDone,
  }: {
    run: RunState;
    filter: Filter;
    /** Deletes what a dry run found. */
    onDeleteNow: () => void;
    /** The passphrase of this run's encrypted backup, reused for its list. */
    backupPassphrase?: PassphraseInput | null;
    onPause: () => void;
    onResume: () => void;
    onStop: () => void;
    onDone: () => void;
  } = $props();

  let now = $state(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    timer = setInterval(() => (now = Date.now()), 1000);
  });
  onDestroy(() => clearInterval(timer));

  const handled = $derived(processed(run.totals));
  const finished = $derived(run.summary !== null);
  const paused = $derived(run.pausedAt !== null);
  const completed = $derived(finished && !run.summary?.cancelled && !run.summary?.error);
  const fraction = $derived(completed ? 1 : run.expected > 0 ? Math.min(handled / run.expected, 1) : 0);
  const elapsed = $derived(activeMs(run, now));
  // Only this session's work tells how fast it goes.
  const handledNow = $derived(handled - processed(run.prior));
  const remaining = $derived(
    !finished && !paused && handledNow >= 5 && run.expected > handled
      ? (elapsed / handledNow) * (run.expected - handled)
      : null,
  );
  const title = $derived.by(() => {
    if (run.summary?.error) return t("progress.error");
    if (run.summary?.cancelled) return t("progress.stopped");
    if (finished) return run.dryRun ? t("progress.dryDone") : t("progress.done");
    if (paused) return t("progress.paused");
    return run.dryRun ? t("progress.dryRunning") : t("progress.running");
  });

  let logBox: HTMLDivElement | undefined = $state();
  let follow = $state(true);

  let scrollFrame: number | undefined;
  $effect(() => {
    // Keep the newest line in view unless the user scrolled up. Once per
    // frame is enough: a dry run of found messages logs hundreds of lines a
    // second, and every scroll makes the browser lay the log out again.
    void run.log.length;
    if (!follow || scrollFrame !== undefined) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = undefined;
      if (follow && logBox) logBox.scrollTop = logBox.scrollHeight;
    });
  });
  onDestroy(() => {
    if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
  });

  function onScroll() {
    if (logBox) follow = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 40;
  }

  let choosing = $state(false);
  let confirm: ConfirmDelete | undefined = $state();
  const names = $derived(new Map(run.targets.map((p) => [p.target.id, p.target.name])));
  const placeName = (id: string) => names.get(id) ?? "";
  const wouldDelete = $derived(run.totals.deleted);
  const places = $derived(
    describePlaces(
      run.targets.filter((p) => p.stats.deleted > 0 && p.target.kind === "guild").length,
      run.targets.filter((p) => p.stats.deleted > 0 && p.target.kind !== "guild").length,
    ),
  );

  const timeFmt = $derived(dateTimeFormat(i18n.locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  const time = (at: number) => timeFmt.format(at);
</script>

<div class="progress">
  <section class="card head">
    <div class="title-row">
      <div class="heading">
        <h2>
          {#if !finished && !paused}<span class="spinner"></span>{/if}
          {title}
        </h2>
        <StatusLine activity={run.activity} waiting={run.waiting} {placeName} busy={!finished} {paused} />
      </div>
      <div class="actions">
        {#if finished}
          <!-- Only when nothing was exported while running: afterwards the
               deleted messages cannot be found again. -->
          {#if !run.exportPath}
            <button
              class="btn"
              onclick={() => (choosing = true)}
              disabled={choosing || run.totals.deleted === 0}
              title={t("progress.saveHint")}
            >
              {run.dryRun ? t("progress.exportFound") : t("progress.exportDeleted")}
            </button>
          {/if}
          <button class="btn" class:primary={!run.dryRun} onclick={onDone}>{t("progress.backToSettings")}</button>
          {#if run.dryRun && !run.summary?.error && wouldDelete > 0}
            <button class="btn danger" onclick={() => confirm?.open()}>
              {t("progress.deleteNow", { count: wouldDelete })}
            </button>
          {/if}
        {:else}
          {#if paused}
            <button class="btn" onclick={onResume}>{t("progress.resume")}</button>
          {:else}
            <button class="btn" onclick={onPause}>{t("progress.pause")}</button>
          {/if}
          <button class="btn" onclick={onStop}>{t("progress.stop")}</button>
        {/if}
      </div>
    </div>

    <div
      class="bar"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={Math.round(fraction * 100)}
      class:paused
    >
      <div class="fill" style:width="{fraction * 100}%"></div>
    </div>

    <div class="stats">
      <div class="stat ok">
        <span class="value num">{num(run.totals.deleted)}</span>
        <span class="label">{run.dryRun ? t("progress.wouldDelete") : t("progress.deleted")}</span>
      </div>
      <div class="stat">
        <span class="value num">{num(run.totals.skipped)}</span>
        <span class="label">{t("progress.skipped")}</span>
      </div>
      <div class="stat" class:bad={run.totals.failed > 0}>
        <span class="value num">{num(run.totals.failed)}</span>
        <span class="label">{t("progress.failed")}</span>
      </div>
      <div class="stat time">
        <span class="value num">{formatDuration(elapsed)}</span>
        <span class="label">
          {#if remaining !== null}{t("progress.left", { time: formatDuration(remaining) })}{:else}{t("progress.elapsed")}{/if}
        </span>
      </div>
    </div>

    {#if run.othersSaved > 0}
      <p class="callout small info">{t("progress.savedFromOthers", { count: run.othersSaved })}</p>
    {/if}
    {#if run.backup && "archive" in run.backup}
      <p class="callout small info backup">
        <span>{t("progress.backupSealed", { files: num(run.backup.files), messages: num(run.backup.messages) })}</span>
        <code title={run.backup.archive}>{run.backup.archive}</code>
        <button class="link" onclick={() => run.backup && "archive" in run.backup && revealItemInDir(run.backup.archive)}>
          {t("open.show")}
        </button>
      </p>
    {:else if run.backup}
      <p class="callout small warn">{t("progress.backupKept", { reason: run.backup.reason })}</p>
    {/if}
    {#if run.exportPath}
      <p class="callout small info backup">
        <span>{finished ? t("progress.exportedTo") : t("progress.exportingTo")}</span>
        <code title={run.exportPath}>{run.exportPath}</code>
        {#if finished}
          <button class="link" onclick={() => run.exportPath && revealItemInDir(run.exportPath)}>{t("open.show")}</button>
        {/if}
      </p>
    {/if}
    {#if choosing}
      <ExportPanel
        name="erasecord-{run.dryRun ? 'dry-run' : 'deleted'}-{new Date().toISOString().slice(0, 10)}"
        knownPassphrase={backupPassphrase}
        write={(path, passphrase) => api.exportRun(path, passphrase)}
        onClose={() => (choosing = false)}
      />
    {/if}
    {#if run.summary?.error}
      <p class="callout error small">{run.summary.error}</p>
    {:else if finished && run.dryRun}
      <p class="callout info small">{t("progress.dryNote")}</p>
    {/if}
  </section>

  <ConfirmDelete bind:this={confirm} count={wouldDelete} upTo={false} {places} {filter} onConfirm={onDeleteNow} />

  <div class="columns">
    <section class="card targets" aria-label={t("progress.targetsLabel")}>
      {#each run.targets as item (item.target.id)}
        <div class="target" class:active={item.status === "running"}>
          <Avatar name={item.target.name} url={item.target.icon_url} size={24} />
          <span class="name" title={item.error ?? undefined}>{targetLabel(item.target)}</span>
          <span class="state small num">
            {#if item.status === "pending"}
              <span class="muted">{finished ? t("progress.notStarted") : t("progress.waiting")}</span>
            {:else if item.status === "failed"}
              <span class="warn">{t("progress.couldNotSearch")}</span>
            {:else}
              {num(item.stats.deleted)}{#if item.estimate !== null}<span class="muted">&nbsp;/&nbsp;{num(item.estimate)}</span>{/if}
              {#if item.status === "done"}<span class="check" role="img" aria-label={t("progress.doneTag")}>✓</span>{/if}
              {#if item.status === "stopped"}<span class="muted">· {t("progress.stoppedTag")}</span>{/if}
            {/if}
          </span>
        </div>
      {/each}
    </section>

    <section class="card log" aria-label={t("progress.activity")}>
      <h3>{t("progress.activity")}</h3>
      <div class="lines" bind:this={logBox} onscroll={onScroll}>
        {#each run.log as line (line.id)}
          <div class="line {line.tone}">
            <span class="at num">{time(line.at)}</span>
            <span class="text">{line.text}</span>
          </div>
        {:else}
          <p class="muted small">{t("common.starting")}</p>
        {/each}
      </div>
    </section>
  </div>
</div>

<style>
  .backup {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }

  .backup code {
    font-size: 12px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .progress {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: 16px;
    height: 100%;
    min-height: 0;
  }

  .head {
    padding: 18px 20px;
    display: grid;
    gap: 14px;
  }

  .heading {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .title-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  .bar {
    height: 8px;
    border-radius: 999px;
    background: var(--panel-2);
    overflow: hidden;
  }

  .fill {
    height: 100%;
    background: var(--accent);
    border-radius: inherit;
    transition: width 0.4s ease;
  }

  .bar.paused .fill {
    background: var(--muted);
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  @media (max-width: 640px) {
    .stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .stat {
    display: grid;
    gap: 2px;
  }

  .stat .value {
    font-size: 22px;
    font-weight: 700;
  }

  .stat.ok .value {
    color: var(--ok);
  }

  .stat.bad .value {
    color: var(--danger);
  }

  .stat.time .value {
    font-size: 16px;
    padding-top: 5px;
  }

  .label {
    color: var(--muted);
    font-size: 13px;
  }

  .columns {
    display: grid;
    grid-template-columns: minmax(240px, 320px) 1fr;
    gap: 16px;
    min-height: 0;
  }

  @media (max-width: 760px) {
    .columns {
      grid-template-columns: 1fr;
    }
  }

  .targets {
    overflow-y: auto;
    padding: 6px;
    min-height: 160px;
  }

  .target {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 8px;
    border-radius: 8px;
  }

  .target.active {
    background: var(--accent-soft);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .state {
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }

  .warn {
    color: var(--warn);
  }

  .check {
    color: var(--ok);
    font-weight: 700;
  }

  .log {
    display: flex;
    flex-direction: column;
    min-height: 200px;
    overflow: hidden;
  }

  .log h3 {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
  }

  .lines {
    flex: 1;
    overflow-y: auto;
    padding: 8px 14px;
    font-size: 12.5px;
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }

  .line {
    display: flex;
    gap: 10px;
    padding: 1px 0;
  }

  .at {
    color: var(--muted);
    flex: none;
  }

  .text {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .line.muted .text {
    color: var(--muted);
  }

  .line.warn .text {
    color: var(--warn);
  }

  .line.error .text {
    color: var(--danger);
  }
</style>
