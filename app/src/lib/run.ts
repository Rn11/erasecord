// State of a clean-up run as the UI shows it, built from the job events.

import { describeNotice, describeSkip, formatDate, messagePreview } from "./format";
import { t } from "./i18n.svelte";
import type { Waiting } from "./status";
import type { Activity, JobEvent, Stats, Summary, Target } from "./types";

export type TargetStatus = "pending" | "running" | "done" | "stopped" | "failed";

export interface TargetProgress {
  target: Target;
  status: TargetStatus;
  estimate: number | null;
  stats: Stats;
  error: string | null;
}

export type LogTone = "ok" | "muted" | "warn" | "error";

export interface LogLine {
  id: number;
  at: number;
  tone: LogTone;
  text: string;
}

export interface RunState {
  dryRun: boolean;
  targets: TargetProgress[];
  /** Matching messages according to the preview. */
  expected: number;
  totals: Stats;
  /** The target being worked on. */
  currentId: string | null;
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  finishedAt: number | null;
  summary: Summary | null;
  log: LogLine[];
  /** Totals of the run this one continues, if any. */
  prior: Stats;
  /** The expected total is unknown up front and grows with each estimate. */
  growExpected: boolean;
  /** What the run is doing right now, and what it waits for. */
  activity: Activity | null;
  waiting: Waiting | null;
  /** Where the messages are exported to while the run goes. */
  exportPath: string | null;
  /** Messages of others whose files were saved. */
  othersSaved: number;
  /** What became of an encrypted backup. */
  backup: { archive: string; files: number; messages: number } | { folder: string; reason: string } | null;
}

const MAX_LOG_LINES = 500;
let nextLogId = 0;

const noStats = (): Stats => ({ deleted: 0, skipped: 0, failed: 0 });

/** What a continued run already did. */
export interface ResumeFrom {
  finished: string[];
  stats: Stats;
}

export function newRun(targets: Target[], expected: number, dryRun: boolean, resume?: ResumeFrom): RunState {
  const prior = resume ? { ...resume.stats } : noStats();
  return {
    dryRun,
    targets: targets.map((target) => ({
      target,
      status: resume?.finished.includes(target.id) ? "done" : "pending",
      estimate: null,
      stats: noStats(),
      error: null,
    })),
    expected: resume ? processed(prior) : expected,
    totals: { ...prior },
    prior,
    growExpected: !!resume,
    backup: null,
    othersSaved: 0,
    activity: null,
    waiting: null,
    exportPath: null,
    currentId: null,
    startedAt: Date.now(),
    pausedAt: null,
    pausedMs: 0,
    finishedAt: null,
    summary: null,
    log: [],
  };
}

export function processed(stats: Stats): number {
  return stats.deleted + stats.skipped + stats.failed;
}

/** Milliseconds spent working, without pauses. */
export function activeMs(run: RunState, now: number): number {
  const end = run.finishedAt ?? run.pausedAt ?? now;
  return Math.max(0, end - run.startedAt - run.pausedMs);
}

function log(run: RunState, tone: LogTone, text: string) {
  run.log.push({ id: nextLogId++, at: Date.now(), tone, text });
  if (run.log.length > MAX_LOG_LINES) run.log.splice(0, run.log.length - MAX_LOG_LINES);
}

/** Ends a run that could not be started, or whose start failed. */
export function failRun(run: RunState, error: string) {
  run.summary = { stats: run.totals, cancelled: false, error };
  run.finishedAt = Date.now();
}

export function applyEvent(run: RunState, event: JobEvent) {
  const progress =
    "target_id" in event ? run.targets.find((t) => t.target.id === event.target_id) : undefined;
  const name = progress?.target.name ?? "";

  switch (event.type) {
    case "target_started":
      if (progress) progress.status = "running";
      run.currentId = event.target_id;
      log(run, "muted", t("log.searching", { name: event.name }));
      break;
    case "target_estimate":
      if (progress) progress.estimate = event.total;
      if (run.growExpected) run.expected += event.total;
      break;
    case "deleted": {
      if (progress) progress.stats.deleted++;
      run.totals.deleted++;
      const params = {
        name,
        date: formatDate(event.sent_at),
        preview: messagePreview(event.content, event.attachments.length),
      };
      log(run, "ok", t(event.dry_run ? "log.wouldDelete" : "log.deleted", params));
      break;
    }
    case "skipped":
      if (progress) progress.stats.skipped++;
      run.totals.skipped++;
      log(run, "muted", t("log.skipped", { reason: describeSkip(event.reason), name }));
      break;
    case "failed":
      if (progress) progress.stats.failed++;
      run.totals.failed++;
      log(run, "error", t("log.failed", { name, error: event.error }));
      break;
    case "saved_from_others":
      run.othersSaved++;
      log(
        run,
        "ok",
        t("log.savedFromOthers", { count: event.saved.length, author: event.author, name, date: formatDate(event.sent_at) }),
      );
      break;
    case "not_saved_from_others":
      log(run, "warn", t("log.notSavedFromOthers", { name, error: event.error }));
      break;
    case "channel_unreachable":
      if (progress) progress.stats.skipped += event.messages;
      run.totals.skipped += event.messages;
      log(run, "warn", t("log.unreachable", { count: event.messages, name, error: event.error }));
      break;
    case "target_failed":
      if (progress) {
        progress.status = "failed";
        progress.error = event.error;
      }
      log(run, "error", t("log.searchFailed", { name, error: event.error }));
      break;
    case "target_finished":
      if (progress) {
        progress.stats = event.stats;
        if (progress.status !== "failed") progress.status = "done";
      }
      break;
    case "notice":
      run.waiting = { notice: event.notice, at: Date.now() };
      log(run, "warn", describeNotice(event.notice));
      break;
    case "activity":
      run.activity = event.activity;
      if (event.activity.kind === "break") {
        log(run, "muted", t("log.break", { seconds: Math.ceil(event.activity.ms / 1000) }));
      }
      break;
    case "backup_sealed":
      run.backup = { archive: event.archive, files: event.files, messages: event.messages };
      log(run, "ok", t("log.backupSealed", { path: event.archive }));
      break;
    case "backup_kept":
      run.backup = { folder: event.folder, reason: event.reason };
      log(run, "warn", t("log.backupKept", { path: event.folder, reason: event.reason }));
      break;
    case "finished":
      run.summary = { stats: event.stats, cancelled: event.cancelled, error: event.error };
      run.finishedAt = Date.now();
      run.totals = {
        deleted: run.prior.deleted + event.stats.deleted,
        skipped: run.prior.skipped + event.stats.skipped,
        failed: run.prior.failed + event.stats.failed,
      };
      if (run.pausedAt !== null) {
        run.pausedMs += Date.now() - run.pausedAt;
        run.pausedAt = null;
      }
      // The target that was interrupted reported "finished" as well.
      if (event.cancelled || event.error) {
        const current = run.targets.find((t) => t.target.id === run.currentId);
        if (current && current.status === "running") current.status = "stopped";
      }
      for (const t of run.targets) if (t.status === "running") t.status = "done";
      log(
        run,
        event.error ? "error" : "muted",
        event.error
          ? t("log.stoppedError", { error: event.error })
          : t(event.cancelled ? "log.stopped" : "log.finished"),
      );
      break;
  }
}
