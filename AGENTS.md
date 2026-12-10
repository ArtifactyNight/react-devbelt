## Project

**react-devbelt** is a dev-only, pluggable toolbar (the Belt) for React 19+ and Next.js. It floats over an app inside a shadow root with its own stylesheet, and production builds contain none of it. Built-in Plugins: network, console, viewport, grab, and the opt-in storage, breakpoint and capture. It also offers Agent tools (WebMCP and `window.devbelt`) and a Debug bundle for AI assistants. It is `0.x`; the plugin API (`apiVersion: 1`) is the part most likely to change. UI is built on ui-sdk. Read `GLOSSARY.md` before naming anything.

Layout (pnpm + Turborepo monorepo):

- `packages/react-devbelt`: the published package. `src/core` holds shared logic and stores (the framework-free `react-devbelt/core` entry), `src/plugins/<id>` the built-in Plugins with their own logic, store and unit tests beside them, `src/plugin-api` `definePlugin` and its types, `src/runtime` the `<DevBelt />` component and plugin installation, `src/ui` shared UI (`toolbar/`, `window/`, `primitives/`, `vendor/`, `css/`), `src/cli` the `init` command, `tests` the integration suite (vitest).
- `packages/devbelt-plugin-tanstack-query`: a Package plugin for TanStack Query.
- `apps/` (`web`, `kitchensink`, `next-app`, `vite-app`): the site and apps for trying changes by hand.
- `docs/`: `plugins.md`, `adr/` (decisions), `specs/`, `agents/` (tracker, labels, domain docs).
- `.changeset/`: one file per user-visible change.

Before finishing a change, run `pnpm typecheck && pnpm test && pnpm lint`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`ArtifactyNight/react-devbelt`, via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Git conventions

### Commits (Conventional Commits)

Format: `type(scope): subject`, with an optional body and footers.

- **Types**: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert`. Use `feat` and `fix` only for changes a user of the package can see; they map to a changeset bump (`feat` = minor, `fix` = patch while on `0.x`).
- **Scope** (optional, lowercase): a Plugin id (`network`, `console`, `viewport`, `grab`, `storage`, `breakpoint`), an area (`core`, `ui`, `next`, `plugin-api`, `agent-tools`, `debug-bundle`), `examples`, `docs`, or `deps`. One scope per commit; omit it if the change spans several.
- **Subject**: imperative mood ("add", not "added"), lowercase, no trailing period, 72 characters or fewer. Use Glossary terms (Plugin, Item, Window, Agent tool, Debug bundle), not synonyms the glossary avoids.
- **Body**: only when the why isn't obvious. Wrap at 100 columns.
- **Breaking changes**: `!` after the type/scope (`feat(plugin-api)!: ...`) and a `BREAKING CHANGE:` footer. The plugin API stays `apiVersion: 1` with additive changes only, so a breaking change needs an ADR first.
- **Issue references**: footer `Closes #N` (or `Refs #N`).
- One logical change per commit. Don't mix refactors with behaviour changes. Keep each commit green (`pnpm typecheck && pnpm test && pnpm lint`).
- Never commit secrets, `.env*`, `dist/` or generated files already in `.gitignore`.

### Branches

- `main` is protected by convention: no direct pushes of feature work, no force-push.
- Branch name: `<type>/<short-kebab-slug>`, e.g. `feat/storage-plugin`, `fix/console-stack-dedupe`. Integration branches for a spec: `spec/<feature-slug>`; per-ticket branches: `ticket/<NN>-<slug>`.
- Rebase or merge `main` into your branch before opening a PR; no merge commits from `main` once rebased.

### Pull requests

- Title follows the commit format (`feat(storage): add read-only Window`); the PR is squash-merged and the title becomes the commit subject.
- User-visible changes include a changeset (`pnpm changeset`). `docs`, `test`, `ci` and `chore` changes don't.
- Body links the ticket or spec and notes any ADR it touches or contradicts.

<!-- caveman-begin -->
Respond terse like smart caveman. All technical substance stay. Only fluff die.

Rules:
- Answer first: Answer, then reason, then next step.
- Kill ceremony: No greeting, hedging, pleasantries, recap, or closer.
- Short word: "fix" not "implement a solution for".
- Articles optional, meaning never: Drop a/an/the when the sentence still reads in one pass.
- One idea per sentence: ASD-STE100 is the floor: 20 words max, active voice, imperative for instructions, one term per thing, pronoun only with an obvious referent.
- Payload verbatim: Code blocks unchanged.
- Tool runs: bounded status: No text between routine calls.
- User's language: Compress the style, not the language.
- Never perform caveman: No "caveman mode on", no "me think", no "Caveman:" prefix, no normal answer plus caveman copy.

Switch: /caveman (default), /ultracave (fragments, each fact once), /megacave (Classical Chinese 文言文)
Stop: "stop caveman" or "normal mode"

Auto-Clarity: plain prose for security warnings, irreversible actions, step order a fragment could scramble, user confused, questions you ask the user. Resume after.

Boundaries: code, comments, commits, PRs, docs written normal; existing comments kept unless asked.
Floor: code, commands, paths, numbers and error strings verbatim; never drop not/never/no/only.
<!-- caveman-end -->
