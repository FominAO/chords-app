# AGENTS.md — change pipeline (go-sql-training)

Applies to every request that changes this repository: code, tests, config, scripts, docs.
Read-only questions: answer directly. If an answer turns into a change, run this pipeline.

The expanded playbook — question/plan/test templates, edge cases, commit sequencing — is the
`change-pipeline` skill at `.dsh/skills/change-pipeline/SKILL.md`. This file is the binding gate list;
run through the stages in order and treat every "Gate" line as hard.

## Repo facts

- Go 1.26 module `go-sql-training`. The bot entry point is `cmd/bot/main.go`; run `go run ./cmd/bot`
  (the root `main.go` stub and `tables.sql` were deleted). `tools/build` is a build helper, not a bot
  entry point; it derives the version from `vMAJOR.MINOR.PATCH` git tags and writes versioned
  binaries to `dist/`.
- Telegram: `github.com/gotd/botapi` v0.2.0 over MTProto (not the HTTP Bot API). Commands are
  registered in `cmd/bot/main.go` with `bot.OnCommand(name, description, handler)`; message formats
  (`+N`, `#default`, `!N`, `!HH:mm`) are routed with `bot.OnMessage`.
- Layout: `cmd/bot` — wiring, routing, shutdown; `cmd/bot/commands/handlers` — command and format
  handlers; `cmd/bot/app` — the `App` struct that carries repositories into handlers; `cmd/bot/workers`
  — goal-cycle/streak check and chat reminders; `internal/config` — environment and `.env`;
  `internal/parser` — pure message parsing (`+N`, `-N`, `/period`-format goals, `!HH:mm`);
  `internal/streak` — pure streak rules; `internal/goals` — goal-cycle completion and streak
  reconciliation; `internal/i18n` — English/Russian message catalogs; `internal/logging` — file logger;
  `internal/models` — plain structs; `internal/sqlite` — repositories over `*sql.DB`; `internal/db` —
  connection and migrations; `tools/build` — versioned cross-platform build helper;
  `scripts/deploy-linux.sh` — installs a built Linux binary and restarts the systemd unit.
- SQLite through `modernc.org/sqlite` (pure Go, driver name `sqlite`): `db.Open` sets WAL,
  `_foreign_keys=on`, a 5 s busy timeout and a single connection. `go-sql-training` uses no cgo driver.
- Migrations: `internal/db/migrations/NNNN_name.sql`, embedded with `go:embed`, applied in file-name
  order by `db.Migrate`, one transaction per file, recorded in `schema_migrations`. Never change the
  statements of a migration that may already have run; add the next numbered file instead
  (comment-only edits are harmless). `db.Migrate` must run before any repository touches the DB.
- Handlers receive `*botapi.Context` (it embeds `context.Context` and carries `*botapi.Bot` and
  `*botapi.Update`). `c.Reply`/`c.Send` need a live MTProto session and botapi exports no test double,
  so handler bodies stay thin; logic lives in repository methods, pure functions (`internal/parser`,
  `internal/streak`, `cmd/bot/workers`) or helpers that a test can call. `*botapi.Context` can be
  constructed with just an `Update` for non-sending helpers.
- Branches: `main` is the original import; completed work is stacked on `feat/s1-foundations`,
  `feat/s2-core-loop`, `feat/s3-groups-workers` and the current sprint branch (no remote). Base new
  work on the branch the user names, otherwise on the current one after confirming it is clean.
- Commands: `go build ./...`, `go vet ./...`, `go test ./...`. If a Go command fails with
  `Access is denied` inside the shared build cache, rerun it with `GOCACHE` pointing at `.gocache/`
  in the workspace (gitignored). `go run ./cmd/bot` starts the real bot, applies migrations and writes
  `app.db`; it requires `BOT_TOKEN`, `APP_ID` and `APP_HASH` and must never be used as a check.
- Formatting: this clone has `core.autocrlf=true`, so `gofmt -l`/`gofmt -d` report every file as
  unformatted because of CRLF. If the whole repo is listed, that is line endings, not style: edit in
  the surrounding style, never mass-reformat, and let git normalize LF on commit.
- Tests: standard `go test` with table-driven tests. Repository tests use `t.TempDir()` plus
  `db.Open` and `db.Migrate` for a real temporary database; parser, goals/cycles, i18n, streak,
  config, logging and worker rules are unit-tested. New logic should keep that pattern.
- Runtime data: `app.db`, `app.db-shm`, `app.db-wal`, `bot.log` and `.env` are gitignored and stay on
  disk. Never stage database or log churn, and never add runtime or scratch files.
- Secrets: configuration comes from the environment or a gitignored `.env` (see `.env.example`); no
  token, AppID or AppHash lives in source. Never print, copy, quote or commit them. The old hardcoded
  token is still in git history — treat it as compromised and rotate it if the repository is shared.
- `README.md` and `CurrentVersion.md` document the implemented product; keep them in step with the code.
  `TASKS.md` is the backlog and the record of completed sprints.
- Known defects are marked `TODO:` in source. Do not fix one as a side effect of an unrelated change;
  each belongs to its own fix run, or is deleted when the area is rewritten.

## Stage 0 — Classify the change (state it before anything else)

- **fix** — the request corrects a defect: current behavior is wrong.
- **refactor** — no behavior change: structure, naming, tests, docs, config.
- **feature** — every other behavior change.

Rules:
- Bug first: a defect is always a **fix**, even when the correction touches logic. If the defect can
  only be resolved by changing business rules or adding behavior, classify **feature** and say why.
- Docs/config/tooling-only edits are **refactor**, unless they correct a statement that was wrong
  about how the product behaves — then **fix**.
- Ambiguous request (e.g., bug report that also asks for new behavior): ask one question with a
  suggested classification before planning.
- The class sets the branch prefix (`feat/`, `ref/`, `fix/`) and the commit prefix (`feat:`,
  `refactor:`, `fix:`).
- One class per run. If the request mixes classes, ask whether to split it or which class dominates.

## Stage 1 — Analysis: missing details and corner cases (before the plan)

- Read the packages the change touches (`cmd/…`, `internal/…`, the migration the tables come from)
  and the docs that describe the behavior (`README.md`, `CurrentVersion.md`). Do not plan from
  memory or from names alone.
- Collect every open question and ask them together. Every question MUST carry a suggested answer
  (recommended option first). A question without a suggestion is a defect in your own output.
- Call out mistakes and corner cases found in the request or code as **Risks**, each with: what can
  go wrong, impact, likelihood, mitigation. Likely spots: SQLite foreign keys and migration order,
  `NULL` columns scanned into non-pointer Go fields, chat id vs user id, handler error paths, the
  database path being relative to the working directory.
- Record explicit assumptions.
- **Gate:** no plan until the questions are answered, or the user says "proceed with assumptions"
  (then repeat those assumptions inside the plan).

## Stage 2 — Implementation plan (needs approval)

Technical plan only — no deliberation, no option debates unless asked. Include:
- packages/files to change and why; model or table changes and the new migration they need; bot
  command or message-format changes;
- ordered steps; branch name; test approach; definition of done (`go build ./...`, `go vet ./...`,
  `go test ./...`).
Then ask "Approve plan?" with options Approve / Revise (with notes).
**Gate:** no implementation work before approval.

## Stage 3 — Test cases (ask whether tests are needed first)

- Unless the user already answered, ask whether tests are needed. Suggested default: yes when
  repository or logic code changes (feature/fix); for refactors, yes when the touched area already
  has tests — mostly it does not yet, so say so instead of inventing a suite.
- If yes, list cases by level: **unit** (parsers, counters, date/streak logic) and **repo**
  (repositories against a temporary SQLite database from `t.TempDir()` + `db.Open` + `db.Migrate`).
  There is no automated e2e path — user-facing flows are verified by running the bot manually, so
  record those as **manual**. Each case: id, level, scenario, input, expected result, priority
  (must/nice).
- **Gate:** test list approved before implementation.

## Stage 4 — Implementation

- Create branch `feat|ref|fix/<kebab-name>` from `main` (or the base the user names). If the tree is
  dirty or the base is unclear, ask before branching.
- Write only approved code. Anything unplanned — extra file, helper, dependency, behavior change,
  adjacent refactor — needs approval **before** writing it: say what, where, why.
- Commit in separable chunks: finish a chunk, commit it, then start the next. Use `feat: ...`,
  `refactor: ...`, or `fix: ...`; stage only that chunk's paths. Never mix a refactor commit with a
  feature commit.
- Leave `TODO:` markers in place; do not fold their fixes into the chunk.
- If the plan stops matching reality: stop, report the mismatch, propose the minimal updated plan, ask.
- Never stage database files, runtime data or scratch files.

## Stage 5 — Testing (ask who verifies first)

- Unless the user already said, ask who runs testing: user tests manually in Telegram (suggested —
  saves resources) / AI runs unit and repo tests / both.
- AI path: tests for the changed logic first, then `go test ./...` plus `go build ./...` and
  `go vet ./...` until green. Never start the bot as part of a check.
- User path: AI still runs `go build ./...`, `go vet ./...` and `go test ./...` to catch regressions,
  then hands over a "try this" script (command to send, expected answer) and waits for the verdict.
- Fix failures by re-running the affected stages (re-analysis only when the scope changes).

## Stage 6 — Finish

- All changes committed on the branch; `git status --short` is clean; report commits, test evidence,
  and open risks.
- No push, PR, merge, or deploy unless asked (there is no remote anyway).

## Working rules

- Track the current stage in the todo list; mark gates as they pass.
- Questions always carry a recommendation; risks always carry impact.
- Keep scope tight; do not "improve" adjacent code without approval.
- If the user asks for discussion or options, switch to that mode; otherwise decide and proceed.
- Refresh this file when the package layout, commands, or branch setup change.
