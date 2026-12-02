# EraseCord

Desktop app (Tauri 2 + SvelteKit/Svelte 5) and CLI (Rust) that delete a user's own Discord
messages and analyse a Discord data package locally. Workspace crates: `crates/core` (all logic),
`crates/cli`, `app/src-tauri` (thin command layer). Frontend in `app/src`.

## Commands

Run from the repo root unless noted. CI (`.github/workflows/ci.yml`) runs exactly these.

- Frontend deps + build (the Tauri crate embeds `app/build` at compile time, so build this first):
  `cd app && npm ci && npm run build`
- Type-check frontend: `cd app && npm run check`
- Format check: `cargo fmt --all --check`
- Lint: `cargo clippy --workspace --all-targets -- -D warnings`
- Tests: `cargo test --workspace`
- Dev UI without Tauri (mock backend from `app/src/lib/mock.ts`): `cd app && npm run dev`
- Dev app: `cd app && npm run tauri dev` (`ERASECORD_API_BASE` points it at `tools/fake_discord.py`)

Run the whole CI set locally before pushing; GitHub Actions minutes are scarce.

## Rules

- Translations: every UI string lives in all five locales (`app/src/lib/locales/{en,de,es,sv,uk}.ts`).
  The `Dictionary` type in `i18n.svelte.ts` fails `npm run check` when a key is missing.
- The token never reaches the web view after login; all Discord traffic stays in Rust.
- Never raise the version or touch `CHANGELOG.md` for a release unless asked: the Release workflow
  tags and publishes whenever `main` carries a version without a tag. Version lives in
  `Cargo.toml`, `app/package.json` and `app/src-tauri/tauri.conf.json` and must match.
- Keep Discord pacing conservative (see README "How gentle is it?"); do not lower default delays.
- Prose in UI, docs and comments: plain language, no emoji in code or comments.

## Reply style

Save tokens in every session, local or cloud: answer in caveman style at maximum compression
(`ultracave`). Fragments, one word when one word is enough, each fact once, no greeting, recap or
closer. Keep code, commands, paths, numbers and error strings verbatim, keep every negation, and
answer in the user's language. `.caveman.json` sets this mode for the Caveman plugin; sessions
without the plugin follow this section. Write full sentences for security warnings, irreversible
actions, questions to the user, and anything persisted (code, comments, commits, PRs, docs).

## ECC

ECC is configured for this repo only, inside `.claude/`, so it works the same on every machine and in
the cloud and does not depend on or change any global Claude Code setup.

- Skills in `.claude/skills/`, installed from `ecc-install.json` (Rust/TypeScript patterns, testing,
  accessibility, git workflow). Reapply with
  `node <ecc-plugin>/scripts/install-apply.js --no-hooks --config ecc-install.json`.
- Agents in `.claude/agents/` (`rust-reviewer`, `rust-build-resolver`, `typescript-reviewer`,
  `security-reviewer`) and commands in `.claude/commands/` (`/rust-review`, `/rust-build`,
  `/rust-test`), copied unchanged from ECC 2.2.3 (`agents/`, `commands/`).
- No ECC hook runtime. `.claude/settings.json` turns off the `ecc@ecc` and `ecc@ecc-kore` plugins
  for this repo, so a plugin enabled globally on a machine adds no other skills or hooks here.

Review with `/code-review`, Rust with `/rust-review`, UI with the `frontend-a11y` and
`frontend-design-direction` skills.
