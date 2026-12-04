---
name: release
description: Ship the working tree to main, and to npm when it holds a user-visible change.
disable-model-invocation: true
---

# Release

Typing `/release` authorizes commits, pushes, PR merges and the npm publish for the current
changes. Branch, commit and PR rules are in `AGENTS.md`, "Git conventions".

## 1. Scope

`git fetch`, then list what is uncommitted or ahead of `origin/main`. Take the changes this
task owns, and leave every other modified or untracked file in place (editor rule folders, local
`AGENTS.md` additions). Ask when ownership is unclear.

Pick the path:

- **Publish**: a user of a package under `packages/` can see the change. It needs a changeset.
- **Main only**: docs, README, tests, CI or chores. No changeset, and nothing is published.
  `packages/*/README.md` reaches npm only with the next version; publish for it only if asked.
- **Nothing to ship, changesets or a `Version Packages` PR pending**: go to step 3.

Done when every changed file is assigned to one logical change or deliberately left out.

## 2. Land on main

For each logical change:

1. Branch from `origin/main`.
2. On the publish path, write `.changeset/<slug>.md`.
3. Commit, staging paths by name.
4. Run `pnpm typecheck && pnpm test && pnpm lint` on that branch alone
   (`git stash push -u -- <other paths>` holds the other changes).
5. Push and open the PR.
6. When every check has finished green, squash-merge. No check is marked required, so GitHub
   allows a merge while CI is still running: read the checks yourself.

Wait for checks with the host's PR watch tool when it has one, else `gh pr checks <n>`.

Done when every PR is merged. **Main only** ends here: go to step 4.

## 3. Publish

1. The `Release` workflow opens or updates the `Version Packages` PR, one run at a time. Wait
   for the run of the last merge, since an earlier run leaves that PR incomplete.
2. Read its diff: only versions, changelogs and consumed changesets, with every pending
   changeset accounted for.
3. Wait for `CI` on `main` to succeed for the last merge commit. The PR's own `CI` stays
   `action-required` because a bot opened it; the `main` run is the gate.
4. Squash-merge it. This publishes to npm and cannot be undone.
5. Wait for the `Release` run of that merge, then compare `npm view <package> version` with
   each bumped `package.json`. The registry can lag the run by a minute.

If the run fails, report the failing log line. Publishing uses npm trusted publishing from
`.github/workflows/release.yml`, so a local `npm publish` is not the fallback.

Done when `npm view` shows every bumped version.

## 4. Finish

`git switch main && git pull --ff-only`, keeping the files left out in step 1. Report the PR
links and, on the publish path, each published `package@version`.
