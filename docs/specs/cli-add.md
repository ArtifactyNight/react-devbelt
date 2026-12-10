---
status: ready-for-agent
kind: CLI command
related: ../../GLOSSARY.md, tanstack-query.md
---

# `add` and `remove`: change the Plugin list after `init`

## Problem Statement

`npx react-devbelt init` can add the opt-in Built-in plugins (storage, breakpoint, capture), but only the first time. Once `devbelt.tsx` exists, rerunning `init` prints "add these by hand". A developer who installed the Belt with the defaults and later wants Storage, or who uses TanStack Query, has to read the README, install a package, find the Plugin list and edit imports themselves. The TanStack Query Package plugin is the worst case: `init` only prints a link, because the plugin needs the app's `QueryClient`.

## Solution

Two commands for a project that already has react-devbelt:

- `npx react-devbelt add` shows a multiselect of every Opt-in plugin that applies to the project. Plugins already in the Plugin list start ticked. Ticking adds a Plugin; unticking removes it. `add <ids...>` adds those without asking.
- `npx react-devbelt remove <ids...>` removes those without asking.

Both install or uninstall the Package plugin's package with the project's package manager and edit the Plugin list in place. TanStack Query is offered when the project depends on `@tanstack/react-query`; the CLI finds the app's `QueryClient` and imports it into the Plugin list. `init` uses the same catalogue and planner, so its multiselect offers TanStack Query too.

## User Stories

1. As a developer who installed the Belt with defaults, I want to run one command and pick Storage, so that I don't edit imports by hand.
2. As a developer, I want the picker to show which Opt-in plugins I already have, so that I see the current state before changing it.
3. As a developer, I want to untick a Plugin to remove it, so that adding and removing happen in one place.
4. As a developer using TanStack Query, I want the picker to offer it, so that I don't have to find the package name.
5. As a developer, I want the CLI to install `devbelt-plugin-tanstack-query` with my package manager, so that the import resolves.
6. As a developer, I want the CLI to find my `QueryClient` and pass it to the Plugin, so that the Window shows my queries without further edits.
7. As a developer with several `QueryClient`s, I want to choose which one the Plugin uses, so that it watches the right cache.
8. As a developer whose `QueryClient` is created inside a component, I want exact instructions for my file, so that I can finish the setup by hand without guessing.
9. As a developer, I want a summary of every file change and package command before anything happens, so that I can say no.
10. As a developer removing TanStack Query, I want to be asked whether to uninstall its package, so that I keep it if I plan to come back.
11. As a CI script, I want `add storage capture -y` and `remove storage -y` to run without prompts, so that setup can be scripted.
12. As a developer whose `devbelt.tsx` I edited by hand, I want the CLI to leave a file it can't read safely and tell me what to add, so that my edits survive.
13. As a developer who never ran `init`, I want `add` to tell me to run `init` first, so that I don't get half a setup.
14. As a developer whose app still renders a bare `<DevBelt />`, I want `add` to create `devbelt.tsx` and swap the mount, the way `init` does, so that a Plugin list exists to edit.
15. As a developer running `init` in a TanStack Query app, I want TanStack Query in its picker, so that first setup and later changes behave the same.

## Implementation Decisions

- **Catalogue.** `OPT_IN_PLUGINS` in `src/cli/plugins.ts` gains a `kind` and, for Package plugins, the package name, the import (`{ tanstackQuery } from "devbelt-plugin-tanstack-query"`), the call (`tanstackQuery(queryClient)`) and a required dependency (`@tanstack/react-query`). A Plugin whose required dependency is missing is not offered; asking for it by id fails with a message naming the dependency.
- **Commands and flags.** `add [ids...]`, `remove <ids...>`. Shared flags: `-y/--yes`, `--skip-install`, `--cwd`. `add` with no ids and no TTY fails and lists the ids. `remove` with no ids fails. Ids are validated against the catalogue, as `init --plugins` does today. Only Opt-in plugins are handled; default Plugins are out of scope.
- **Prerequisite.** `react-devbelt` must be in `package.json`. Otherwise: "Set it up first with: npx react-devbelt init", exit 1.
- **Finding the Plugin list.** The Plugin list is the array literal that starts with `...defaultPlugins()`. The CLI looks for it in the generated module (`devbelt.tsx`/`.jsx` beside the host file, as `init` places it) and then in the host file itself (Next layout or `_app`, Vite/CRA entry). Entries are split with a bracket-depth scanner (same approach as `expressionEnd` in `transform.ts`); a Plugin is present when an entry is a call to its factory, with or without arguments. Exactly one Plugin list must be found; zero or several, or an entry it can't split, gives a manual step and no edit to that file.
- **No Plugin list yet.** When the host renders a bare `<DevBelt />`, `add` creates `devbelt.tsx` and swaps the mount with `toolbarMount`/`existingMount`, the same code path as `init`. `<DevBelt plugins={...} />` configured by hand with no recognisable Plugin list gives a manual step.
- **Adding.** Appends the call to the end of the Plugin list, keeps the list on one line if it was on one line, and adds the factory to the `react-devbelt/plugins` named import (Built-in) or adds the package's import line with `addImport` (Package). An existing call with options is never rewritten.
- **Removing.** Deletes the entry, then the factory from its import, and the import line when it becomes empty. For TanStack Query it also deletes the `QueryClient` import the CLI added, only if that identifier is no longer used in the file. The list is left as `[...defaultPlugins()]`; the CLI never swaps `<DevBeltToolbar />` back to `<DevBelt />`.
- **Finding the `QueryClient`.** Scan project source (`.ts .tsx .js .jsx .mjs`, skipping `node_modules`, `dist`, `build`, `.next`, `out` and dot folders) for `new QueryClient(`. Classify each hit:
  - module level `export const X = new QueryClient(`: importable as `X`;
  - module level `const X = new QueryClient(` without export: importable after adding `export` to that line (shown in the plan as an edit);
  - anything else (inside a function, `useState(() => new QueryClient())`, a default export, a getter): not importable.
  One importable hit is used. Several: interactive `select` (path and name); non-interactive gives a manual step. None importable: install the package, then a manual step with a snippet for the matching case (for an in-component client: render the toolbar inside that component and build the Plugin list with `useMemo`).
- **Client and list in one file.** When the Plugin list is in the same file as the client (a Vite `main.tsx`), use the identifier directly and only if its declaration comes before the Plugin list; otherwise a manual step. When the client lives in the host file that imports `devbelt.tsx`, importing it back would be circular: manual step.
- **Write Agent tools.** Not asked. The call is `tanstackQuery(queryClient)`; the closing hint says how to pass `{ agent: { write: true } }`.
- **Packages.** `installCommand` takes package names. Package plugins are installed as dev dependencies, like `react-devbelt`. On remove, an interactive confirm "Uninstall devbelt-plugin-tanstack-query?" defaults to yes; `-y` uninstalls; `--skip-install` skips both.
- **Order and failure.** Plan first, show it, confirm (unless `-y`), install, then write files. A failed install writes nothing. A failed uninstall happens after file writes and says the files are already updated.
- **`init`.** Uses the same catalogue (TanStack Query offered when the dependency is present) and the same Plugin list planner, so a rerun of `init` with new picks edits `devbelt.tsx` instead of printing "add by hand". Its closing hints point to `npx react-devbelt add`.
- **Structure.** Pure planning in `src/cli/plugin-list.ts` (find, parse, add, remove: text in, text out or `null`) and `src/cli/query-client.ts` (scan and classify). `plan.ts` gains `planPlugins(project, { add, remove })` returning the existing `Plan` shape plus package commands. `index.ts` holds prompts and writes only.

## Testing Decisions

- **Seam.** Plain functions over text and temp project folders, like `init.test.ts`. No prompts in tests; the planners take decided inputs.
- **Plugin list.** Find in generated `devbelt.tsx`, in a Vite entry, in a Next layout; one-line and multi-line lists; trailing commas; entries with options (`storage({ pattern: /x/ })`) detected and left untouched; add is idempotent; remove of the last Opt-in plugin leaves `[...defaultPlugins()]`; import specifiers added and removed; import style (quotes, semicolons) matched; unparseable list and two lists return `null`.
- **QueryClient.** Exported, unexported, in-component, `useState` lazy init, several hits, none; same-file before and after the list; client in host file (circular).
- **Plans.** `add` on bare `<DevBelt />` creates `devbelt.tsx`; `add tanstack-query` without `@tanstack/react-query` fails; `remove` of a Package plugin includes the uninstall command; `init` with tanstack-query matches `add`.

## Out of Scope

- Removing or configuring default Plugins (network, console, viewport, grab).
- Editing Plugin options from the CLI.
- Reading the `QueryClient` from React context or rewriting component code to hoist a client.
- Third-party Package plugins not in the catalogue.
- An AST parser: edits stay regex and bracket scanning, with a manual step when unsure.
