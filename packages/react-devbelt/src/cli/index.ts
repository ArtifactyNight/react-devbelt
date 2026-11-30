// `npx react-devbelt init`: detects the project, installs react-devbelt with the
// project's package manager, and wires the default toolbar into it.
// `npx react-devbelt upgrade`: moves react-devbelt and its Package plugins to their latest versions.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import * as p from "@clack/prompts";
import color from "picocolors";

import { atLeast, detectProject, installCommand, type Project } from "./detect";
import { planInit, type Plan } from "./plan";
import { isOptInPlugin, OPT_IN_PLUGINS, type OptInPlugin } from "./plugins";
import { runCommand } from "./run";
import { CHANGELOG_URL, fetchReleases, installedPackages, planUpgrade, upgradeCommands } from "./upgrade";

const HELP = `
${color.bold("react-devbelt")} ${color.dim("· dev toolbar for React and Next.js")}

Usage
  npx react-devbelt init [options]     install and wire up the toolbar
  npx react-devbelt upgrade [options]  update react-devbelt and its plugin packages

Options
  -y, --yes            accept the plan without asking (init: default tools only,
                       unless --plugins says otherwise)
      --plugins <list> init: opt-in tools to add, comma-separated:
                       ${OPT_IN_PLUGINS.map((plugin) => plugin.id).join(", ")} (or "none")
      --skip-install   init: don't install the package, only edit files
      --cwd <dir>      project folder (default: current folder)
  -h, --help           show this help
`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      yes: { type: "boolean", short: "y", default: false },
      "skip-install": { type: "boolean", default: false },
      cwd: { type: "string" },
      plugins: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const command = positionals[0];
  if (values.help || command === undefined || command === "help") {
    console.log(HELP);
    return command === undefined && !values.help ? 1 : 0;
  }
  if (command !== "init" && command !== "upgrade") {
    console.error(`Unknown command "${command}".\n${HELP}`);
    return 1;
  }

  const cwd = resolve(values.cwd ?? process.cwd());
  // no TTY (CI, piped): never wait on a prompt
  const interactive = !values.yes && process.stdin.isTTY === true;

  if (command === "upgrade") {
    if (values.plugins !== undefined || values["skip-install"]) {
      console.error("--plugins and --skip-install only apply to init.");
      return 1;
    }
    return upgrade(cwd, { interactive });
  }

  let plugins: OptInPlugin[] | undefined;
  if (values.plugins !== undefined) {
    const ids = values.plugins.split(",").map((id) => id.trim().toLowerCase()).filter((id) => id && id !== "none");
    const unknown = ids.filter((id) => !isOptInPlugin(id));
    if (unknown.length > 0) {
      console.error(
        `Unknown plugin ${unknown.map((id) => `"${id}"`).join(", ")}. Choose from: ${OPT_IN_PLUGINS.map((plugin) => plugin.id).join(", ")}.`,
      );
      return 1;
    }
    plugins = [...new Set(ids)] as OptInPlugin[];
  }

  return init(cwd, { interactive, install: !values["skip-install"], plugins });
}

async function init(
  cwd: string,
  options: { interactive: boolean; install: boolean; plugins: OptInPlugin[] | undefined },
): Promise<number> {
  p.intro(color.inverse(" react-devbelt init "));

  const project = detectProject(cwd);
  if (!project) {
    p.cancel(`No package.json in ${cwd}. Run this from your app's folder.`);
    return 1;
  }

  if (project.reactVersion && !atLeast(project.reactVersion, "19")) {
    p.cancel(
      `This project uses React ${project.reactVersion}. react-devbelt needs React 19 or newer; upgrade React first.`,
    );
    return 1;
  }
  if (!project.reactVersion) {
    p.log.warn("Couldn't find React in package.json. react-devbelt needs React 19 or newer.");
  }

  let plugins = options.plugins ?? [];
  if (options.plugins === undefined && options.interactive) {
    const picked = await p.multiselect({
      message: `Add opt-in tools? ${color.dim("(space to toggle, enter to continue)")}`,
      required: false,
      options: OPT_IN_PLUGINS.map((plugin) => ({ value: plugin.id, label: plugin.label, hint: plugin.hint })),
    });
    if (p.isCancel(picked)) {
      p.cancel("Nothing changed.");
      return 0;
    }
    plugins = picked;
  }

  const plan = planInit(project, plugins);
  p.note(describe(project, plan, options.install), "Detected");

  if (plan.changes.every((change) => change.content === undefined) && plan.manual.length === 0 && project.alreadyInstalled) {
    p.outro("react-devbelt is already set up here. Nothing to do.");
    return 0;
  }

  if (options.interactive) {
    const go = await p.confirm({ message: "Apply these changes?", initialValue: true });
    if (p.isCancel(go) || !go) {
      p.cancel("Nothing changed.");
      return 0;
    }
  }

  if (options.install && !project.alreadyInstalled) {
    const ok = await install(project);
    if (!ok) return 1;
  }

  for (const change of plan.changes) {
    if (change.content === undefined) {
      p.log.info(`${color.dim(change.file)} already set up`);
      continue;
    }
    const target = join(cwd, change.file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, change.content);
    p.log.success(`${change.kind === "create" ? "Created" : "Updated"} ${color.cyan(change.file)} ${color.dim(`· ${change.summary}`)}`);
  }

  if (plan.manual.length > 0) {
    p.note(
      plan.manual.map((step) => `${step.file ? `${color.cyan(step.file)}\n` : ""}${step.instruction}`).join("\n\n"),
      color.yellow("Do this by hand"),
    );
  }

  const hints: string[] = [];
  if (hasDependency(project, "@tanstack/react-query")) {
    hints.push(
      "This app uses TanStack Query. Its tool needs your QueryClient, so add it by hand: https://github.com/ArtifactyNight/react-devbelt/blob/main/packages/devbelt-plugin-tanstack-query",
    );
  }
  if (plugins.length === 0) {
    hints.push("Opt-in tools later: https://github.com/ArtifactyNight/react-devbelt#-choosing-and-configuring-plugins");
  }
  p.outro(
    `Start your dev server; the toolbar shows at the bottom of the page.${hints.map((hint) => `\n   ${color.dim(hint)}`).join("")}`,
  );
  return 0;
}

function hasDependency(project: Project, name: string): boolean {
  return Boolean(project.pkg.dependencies?.[name] ?? project.pkg.devDependencies?.[name]);
}

function describe(project: Project, plan: Plan, installing: boolean): string {
  const lines = [
    `${color.dim("Framework")}        ${plan.setup}`,
    `${color.dim("React")}            ${project.reactVersion ?? "unknown"}`,
    `${color.dim("Package manager")}  ${project.packageManager}`,
    "",
  ];
  if (installing && !project.alreadyInstalled) {
    const [bin, args] = installCommand(project.packageManager);
    lines.push(`${color.green("+")} ${bin} ${args.join(" ")}`);
  }
  for (const change of plan.changes) {
    const mark = change.content === undefined ? color.dim("✓") : change.kind === "create" ? color.green("+") : color.yellow("~");
    lines.push(`${mark} ${change.file} ${color.dim(`· ${change.content === undefined ? "already set up" : change.summary}`)}`);
  }
  for (const step of plan.manual) {
    lines.push(`${color.red("!")} ${step.file ?? "manual step"} ${color.dim("· couldn't edit safely, see below")}`);
  }
  return lines.join("\n");
}

async function install(project: Project): Promise<boolean> {
  const [bin, args] = installCommand(project.packageManager);
  const ok = await runCommand(project.cwd, bin, args, { running: `Installing with ${bin}`, done: "Installed react-devbelt" });
  if (!ok) p.cancel("No files were changed.");
  return ok;
}

async function upgrade(cwd: string, options: { interactive: boolean }): Promise<number> {
  p.intro(color.inverse(" react-devbelt upgrade "));

  const project = detectProject(cwd);
  if (!project) {
    p.cancel(`No package.json in ${cwd}. Run this from your app's folder.`);
    return 1;
  }
  const installed = installedPackages(project);
  if (!installed.some((entry) => entry.name === "react-devbelt")) {
    p.cancel("react-devbelt isn't in package.json. Set it up with: npx react-devbelt init");
    return 1;
  }

  const spin = p.spinner();
  spin.start("Checking for new versions");
  let releases;
  try {
    releases = await fetchReleases(installed.map((entry) => entry.name));
  } catch (error) {
    spin.error("Couldn't check for new versions");
    p.cancel(error instanceof Error ? error.message : String(error));
    return 1;
  }
  spin.stop("Checked for new versions");

  const plan = planUpgrade(project, releases);
  if (plan.upgrades.length === 0) {
    p.outro(`Already on the latest: ${plan.current.map(({ name, version }) => `${name} ${version}`).join(", ")}.`);
    return 0;
  }

  const commands = upgradeCommands(project.packageManager, plan.upgrades);
  const lines = [
    ...plan.upgrades.map(
      (upgrade) =>
        `${color.yellow("~")} ${upgrade.name} ${color.dim(upgrade.current ?? "?")} → ${color.green(upgrade.latest)}${upgrade.breaking ? color.yellow("  may break") : ""}`,
    ),
    ...plan.current.map(({ name, version }) => `${color.dim("✓")} ${name} ${color.dim(`${version} · latest`)}`),
    "",
    ...commands.map(([bin, args]) => color.dim(`${bin} ${args.join(" ")}`)),
  ];
  p.note(lines.join("\n"), "Updates");
  for (const warning of plan.warnings) p.log.warn(warning);
  if (plan.upgrades.some((upgrade) => upgrade.breaking)) {
    p.log.info(`Changelog: ${CHANGELOG_URL}`);
  }

  if (options.interactive) {
    const go = await p.confirm({ message: "Upgrade now?", initialValue: true });
    if (p.isCancel(go) || !go) {
      p.cancel("Nothing changed.");
      return 0;
    }
  }

  for (const [bin, args] of commands) {
    const ok = await runCommand(project.cwd, bin, args, {
      running: `Upgrading with ${bin}`,
      done: `Upgraded ${args.filter((arg) => arg.includes("@")).join(", ")}`,
    });
    if (!ok) {
      p.cancel("The upgrade didn't finish. Your package.json and lockfile may be partly updated.");
      return 1;
    }
  }

  p.outro("Restart your dev server to load the new version.");
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    p.cancel(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
