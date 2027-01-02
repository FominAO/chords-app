# AGENTS.md — change pipeline (chords-app)

Applies to every request that changes this repository: code, tests, config, scripts, docs.
Read-only questions: answer directly. If an answer turns into a change, run this pipeline.
This file is self-contained; no external playbook is required.

## Repo facts

- `chords-app` is a local-first PWA for storing, editing, viewing, and performing songs with
  chords. `README.md` is the approved v1 specification and the product source of truth.
- Implemented: PWA scaffold, IndexedDB schema v1 and repositories, song domain (keys, chord
  parsing/transposition, markup, sheet layout), library, song view and editor, per-song view
  settings, autosave, the built-in chord library for guitar/ukulele/piano, the modal chord view
  with SVG diagrams and piano keyboard, per-song custom voicings with fallback rules, and
  playlists with a composition screen, saved current position, and contextual previous/next
  navigation on song pages, plus JSON export/import of one song or the whole library (songs and
  playlists, no user settings, copies on normalized title/artist collision), and a chord panel in
  the editor and view (unique chords, cursor insertion, collapsible sticky editor island,
  transposed diagrams for the selected instrument), plus case-insensitive song search by
  title/artist in the library and in the playlist add-songs list. Audio is not part of v1.
- Stack: Preact 11.3.0, TypeScript 6.0.3, Vite 8.4.6, vite-plugin-pwa 2.0.0, idb 8.0.4,
  Vitest 5.1.2, fake-indexeddb 6.2.9, and ESLint 10. Keep TypeScript on 6.0.x while
  `typescript-eslint@8.79` requires `<6.1`. Target platforms are Android Chrome/Edge and desktop
  Chromium; there is no backend.
- Layout: `src/domain` (types, keys, chords, markup, sheet layout, defaults/validation,
  `chordLibrary.ts`, `chordPanel.ts`, `search.ts`, generated `builtinVoicings.ts`, `playlist.ts`,
  `transfer.ts`), `src/data` (IndexedDB schema and repositories, including
  `playlistRepository.ts` and `transferRepository.ts`), `src/ui` (hash router, pages,
  `PlaylistsPage`, `PlaylistPage`, `SongSheet`, `ChordPanel`, `SongSearch`, markup helpers,
  `ChordDialog`, `ChordVoicingEditor`, `FretDiagram`, `PianoKeyboard`, `transferFiles.ts`), with
  co-located `*.test.ts`.
  `scripts/generate-builtin-voicings.mjs` is the dev-only deterministic generator for
  `builtinVoicings.ts`; do not hand-edit generated output. PWA configuration lives in
  `vite.config.ts`; icons are in `public/icons`. The committed `docs/` directory is a generated
  GitHub Pages build and is ignored by ESLint; do not edit it as source.
- Commands (Node >=22.13, npm): `npm install`, `npm run dev`, `npm run build`, `npm run preview`,
  `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:watch`, and `npm run check`
  (typecheck → lint → tests → build). `package-lock.json` is committed. No CI exists. If npm fails
  with ENOSPC, point `npm_config_cache`, `TMP`, and `TEMP` at a drive with free space.
- Automated tests (76 tests in 17 files) cover chord lookup, fallback, mutations and geometry,
  chord panel collection and insertion helpers, song search filtering, playlist ordering and
  navigation, JSON transfer validation and import planning, routing, domain logic, and IndexedDB
  repositories; there is no automated UI/E2E runner yet. Manual browser smoke checks use the
  production preview; report what was not verified.
- Git: `main` is the base branch and `origin` points to the GitHub repository; do not push, merge,
  or deploy without an explicit request. Use `feat/<kebab-name>`, `ref/<kebab-name>`, or
  `fix/<kebab-name>` branches. Base new work on the branch the user names; otherwise use the current
  branch after confirming the tree is clean and the base is clear.
- Docs: `README.md` holds the product specification and, later, the implemented-product docs.
  `TASKS.md` is the future-task backlog. Keep both in step with behavior. There is no
  `CurrentVersion.md` file yet; do not assume it exists.
- Secrets and runtime data: never commit `.env`, credentials, local browser data, exported user
  songs, logs, `node_modules`, `dist`, coverage output, or other generated/scratch files. Do not
  print secrets or user data.
- Product decisions, data rules, and acceptance criteria live in `README.md`. Read it before
  planning a change; do not restate or reinterpret its rules from memory.

## Product constraints

These are hard constraints for v1 unless the user explicitly changes them and `README.md` is updated:

- Local-first and privacy-preserving: after the first load the app must work without the network.
  User data stays in the browser (IndexedDB plus explicit JSON-file export/import).
- No backend, accounts, sync, telemetry, analytics, ads, CDN assets, external fonts, or runtime
  network calls. Only static HTTPS hosting and the PWA service worker are used for delivery/offline.
- Keep the weight budget from README: initial JS+CSS target up to 150 KB gzip excluding icons;
  no bundled webfonts or heavy UI/PDF libraries. Do not add a dependency without approval.
- Preserve user data: version the schema, ship migrations, validate imports before applying them,
  and make imports atomic. Import always adds records with new IDs, creates copies on normalized
  title/artist collision, and never adds a destructive replace mode. Import/export omits user
  settings in v1. Details are in README.
- The song sheet never word-wraps authored lines; overflow is a horizontal scroll. Marker
  highlights, custom-chord fallback behavior, global instrument selection, and other UX rules are
  specified in README and must not be changed as a side effect.
- UI language is Russian. Chord notation is international: `B` is B natural and `Bb` is B flat;
  `H` is not supported.
- All interactive controls must work on Android touch screens and desktop Chromium, including
  keyboard access on desktop. Do not use hover-only actions.
- Core logic — chord/markup parsing, transposition, custom voicing lookup and validation, import
  merging, and layout calculations — must be isolated in testable functions/modules.

## Stage 0 — Classify the change (state it before anything else)

- **fix** — the request corrects a defect: current behavior is wrong.
- **refactor** — no behavior change: structure, naming, tests, docs, config.
- **feature** — every other behavior change.

Rules:

- Bug first: a defect is always a **fix**, even when the correction touches logic. If the defect can
  only be resolved by changing product rules or adding behavior, classify **feature** and say why.
- Docs/config/tooling-only edits are **refactor**, unless they correct a statement that was wrong
  about how the product behaves — then **fix**.
- Ambiguous requests (for example, a bug report that also asks for new behavior): ask one question
  with a suggested classification before planning.
- The class sets the branch prefix (`feat/`, `ref/`, `fix/`) and commit prefix (`feat:`,
  `refactor:`, `fix:`).
- One class per run. If the request mixes classes, ask whether to split it or which class dominates.

## Stage 1 — Analysis: missing details and corner cases (before the plan)

- Read `README.md` and the files the change touches. Do not plan from memory or from names alone.
- Collect every open question and ask them together. Every question MUST carry a suggested answer
  (recommended option first). A question without a suggestion is a defect in your own output.
- Call out mistakes and corner cases in the request or current data rules as **Risks**, each with:
  what can go wrong, impact, likelihood, and mitigation. Typical spots: IndexedDB schema migrations,
  imported IDs and playlist references, invalid or hostile JSON/markup, missing chord definitions,
  transposition boundaries and enharmonic spelling, horizontal-scroll/playlist-gesture conflicts,
  unsaved edits, and service-worker cache updates that could hide data.
- Record explicit assumptions.
- **Gate:** no plan until the questions are answered, or the user says "proceed with assumptions"
  (then repeat those assumptions inside the plan).

## Stage 2 — Implementation plan (needs approval)

Technical plan only — no deliberation, no option debates unless asked. Include:

- files/modules to add or change and why; store/schema changes and the migration they need; UI
  routes/flows; affected product rules from README;
- ordered steps; branch name; test approach; expected docs updates;
- definition of done: `npm run check` passes and the relevant browser flows are verified; for
  docs-only work, the concrete review checks.

Then ask "Approve plan?" with options Approve / Revise (with notes).
**Gate:** no implementation work before approval.

## Stage 3 — Test cases (ask whether tests are needed first)

- Unless the user already answered, ask whether tests are needed. Suggested default: yes for
  feature/fix logic; for refactors, yes when the touched area already has tests and otherwise say
  so instead of inventing a suite; docs-only work normally needs no automated tests.
- If yes, list cases by level: **unit** (pure parsing/transposition/voicing/import/layout logic),
  **component/integration** (IndexedDB repositories, UI state, import/export round trips), and
  **manual** (browser flows on desktop and Android-sized viewport). Each case needs an id, level,
  scenario, input, expected result, and priority (must/nice).
- Vitest is configured (`npm test`). Add a UI/E2E runner only as part of an approved plan, then
  record the command here.
- **Gate:** test list approved before implementation. If the user declines tests, state what
  manual or static verification will be done instead.

## Stage 4 — Implementation

- Create the branch named in the approved plan. If the tree is dirty or the base is unclear, ask
  before branching.
- Write only approved code and docs. Anything unplanned — an extra file, helper, dependency,
  behavior change, or adjacent refactor — needs approval before writing it.
- Update `README.md` with any approved behavior/UX/format changes. If README and code disagree,
  stop and report the mismatch instead of silently choosing one.
- Commit in separable chunks: finish a chunk, commit it with `feat:`, `refactor:`, or `fix:`, then
  start the next. Stage only that chunk's paths; never mix docs-only or refactor commits with a
  feature commit. Leave unrelated `TODO:` markers alone.
- Never stage secrets, runtime data, user exports, generated output, or scratch files.
- If the plan stops matching reality: stop, report the mismatch, propose the minimal updated plan,
  and ask.

## Stage 5 — Testing (ask who verifies first)

- Unless the user already said, ask who runs verification: the user manually in a browser
  (suggested when practical), the AI runs automated checks, or both.
- AI path: run the documented checks for the touched area — typecheck, lint, tests, and production
  build once configured — and verify offline/PWA behavior where relevant. Do not start a backend
  or a replacement app server unless it is part of the approved test approach. Fix failures by
  re-running the affected stages; re-analyze only when scope changes.
- User path: the AI still runs the available automated checks to catch regressions, then gives a
  concise "try this" script with expected results and waits for the verdict.
- A green build is not evidence that browser-only requirements (install, offline, touch/keyboard
  navigation, horizontal scrolling, import/export, local persistence) work; verify or report what
  was not verified.

## Stage 6 — Finish

- All approved changes committed on the branch; `git status --short` is clean. Report commits,
  test/skip evidence, and open risks.
- No push, PR, merge, or deploy unless asked.

## Working rules

- Track the current stage in the todo list; mark gates as they pass.
- Questions always carry a recommendation; risks always carry impact.
- Keep scope tight; do not "improve" adjacent code or behavior without approval.
- If the user asks for discussion or options, switch to that mode; otherwise decide and proceed
  within the approved scope.
- Refresh this file whenever the package layout, commands, test setup, or branch setup changes.
