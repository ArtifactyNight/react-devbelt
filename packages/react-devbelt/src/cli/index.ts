// `npx react-devbelt init`: detects the project, installs react-devbelt with the
// project's package manager, and wires the default toolbar into it.
// `npx react-devbelt add` / `remove`: changes the Opt-in plugins in the Plugin list.
// `npx react-devbelt upgrade`: moves react-devbelt and its Package plugins to their latest versions.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import * as p from "@clack/prompts";
import color from "picocolors";

import { atLeast, detectProject, installCommand, type Project, uninstallCommand } from "./detect";
import { currentPlugins, hasDependency, type Plan, planInit, planPlugins } from "./plan";
import { catalogEntry, type CatalogPlugin, isOptInPlugin, OPT_IN_PLUGINS, type OptInPlugin } from "./plugins";
import { type ClientSite, findQueryClients } from "./query-client";
import { runCommand } from "./run";
import { CHANGELOG_URL, fetchReleases, installedPackages, planUpgrade, upgradeCommands } from "./upgrade";

const IDS = OPT_IN_PLUGINS.map((plugin) => plugin.id).join(", ");

const HELP = `
${color.bold("react-devbelt")} ${color.dim("· dev toolbar for React and Next.js")}

Usage
  npx react-devbelt init [options]          install and wire up the toolbar
  npx react-devbelt add [plugins] [options] pick Opt-in plugins; with names, add those
  npx react-devbelt remove <plugins>        take Opt-in plugins out of the Plugin list
  npx react-devbelt upgrade [options]       update react-devbelt and its plugin packages

Plugins
  ${IDS}

Options
  -y, --yes            accept the plan without asking (init: default tools only,
                       unless --plugins says otherwise)
      --plugins <list> init: Opt-in plugins to add, comma-separated (or "none")
      --skip-install   init, add, remove: don't install or uninstall packages, only edit files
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

  const [command, ...rest] = positionals;
  if (values.help || command === undefined || command === "help") {
    console.log(HELP);
    return command === undefined && !values.help ? 1 : 0;
  }
  if (command !== "init" && command !== "upgrade" && command !== "add" && command !== "remove") {
    console.error(`Unknown command "${command}".\n${HELP}`);
    return 1;
  }

  const cwd = resolve(values.cwd ?? process.cwd());
  // no TTY (CI, piped): never wait on a prompt
  const interactive = !values.yes && process.stdin.isTTY === true;
  const install = !values["skip-install"];

  if (command === "upgrade") {
    if (values.plugins !== undefined || values["skip-install"]) {
      console.error("--plugins and --skip-install only apply to init, add and remove.");
      return 1;
    }
    return upgrade(cwd, { interactive });
  }
  if (command !== "init" && values.plugins !== undefined) {
    console.error(`--plugins only applies to init. Name the plugins instead: npx react-devbelt ${command} storage`);
    return 1;
  }
  if (command !== "init") {
    const ids = parseIds(rest);
    if (!ids) return 1;
    return command === "add"
      ? changePlugins(cwd, { interactive, yes: values.yes, install, add: ids, remove: [] })
      : changePlugins(cwd, { interactive, yes: values.yes, install, add: [], remove: ids });
  }
  if (rest.length > 0) {
    console.error(`init takes no names. Use --plugins ${rest.join(",")}`);
    return 1;
  }

  let plugins: OptInPlugin[] | undefined;
  if (values.plugins !== undefined) {
    const ids = parseIds(values.plugins.split(",").filter((id) => id.trim().toLowerCase() !== "none"));
    if (!ids) return 1;
    plugins = ids;
  }

  return init(cwd, { interactive, install, plugins });
}

/** Validates plugin names. Prints the error and returns `undefined` on an unknown one. */
function parseIds(raw: string[]): OptInPlugin[] | undefined {
  const ids = raw.flatMap((id) => id.split(",")).map((id) => id.trim().toLowerCase()).filter(Boolean);
  const unknown = ids.filter((id) => !isOptInPlugin(id));
  if (unknown.length > 0) {
    console.error(`Unknown plugin ${unknown.map((id) => `"${id}"`).join(", ")}. Choose from: ${IDS}.`);
    return undefined;
  }
  return [...new Set(ids)] as OptInPlugin[];
}

/** Opt-in plugins that apply to this project: a Package plugin needs its library. */
function available(project: Project): CatalogPlugin[] {
  return OPT_IN_PLUGINS.filter((plugin) => !plugin.requires || hasDependency(project, plugin.requires));
}

/** Fails, with a message, when a picked Package plugin's library isn't in package.json. */
function checkRequirements(project: Project, ids: readonly OptInPlugin[]): boolean {
  for (const id of ids) {
    const plugin = catalogEntry(id);
    if (plugin.requires && !hasDependency(project, plugin.requires)) {
      p.cancel(`${plugin.label} needs ${plugin.requires}, which isn't in package.json.`);
      return false;
    }
  }
  return true;
}

/**
 * The QueryClient to wire TanStack Query to: the only importable one, or the one
 * picked from several. `undefined` leaves a manual step in the plan.
 */
async function chooseClient(project: Project, interactive: boolean): Promise<ClientSite | undefined | symbol> {
  const sites = findQueryClients(project.cwd);
  const importable = sites.filter((site) => site.kind !== "inline" && site.name);
  if (importable.length === 1) return importable[0];
  if (importable.length === 0) return sites[0];
  if (!interactive) return undefined;
  const picked = await p.select({
    message: "Which QueryClient should TanStack Query watch?",
    options: importable.map((site, index) => ({
      value: index,
      label: `${site.name} ${color.dim(`${site.file}:${site.line}`)}`,
    })),
  });
  return p.isCancel(picked) ? picked : importable[picked];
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
  if (!checkRequirements(project, plugins)) return 1;
  if (options.plugins === undefined && options.interactive) {
    const picked = await p.multiselect({
      message: `Add opt-in tools? ${color.dim("(space to toggle, enter to continue)")}`,
      required: false,
      options: available(project).map((plugin) => ({ value: plugin.id, label: plugin.label, hint: plugin.hint })),
    });
    if (p.isCancel(picked)) {
      p.cancel("Nothing changed.");
      return 0;
    }
    plugins = picked;
  }

  let queryClient: ClientSite | undefined;
  if (plugins.includes("tanstack-query")) {
    const chosen = await chooseClient(project, options.interactive);
    if (typeof chosen === "symbol") {
      p.cancel("Nothing changed.");
      return 0;
    }
    queryClient = chosen;
  }

  const plan = planInit(project, plugins, { queryClient });
  const packages = [
    ...(project.alreadyInstalled ? [] : ["react-devbelt"]),
    ...plugins.map((id) => catalogEntry(id).package).filter((name) => name !== undefined && !hasDependency(project, name)),
  ] as string[];
  const commands = options.install && packages.length > 0 ? [installCommand(project.packageManager, packages)] : [];
  p.note(describe(project, plan, commands), "Detected");

  if (plan.changes.every((change) => change.content === undefined) && plan.manual.length === 0 && commands.length === 0) {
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

  for (const [bin, args] of commands) {
    const ok = await runCommand(project.cwd, bin, args, { running: `Installing with ${bin}`, done: `Installed ${packages.join(", ")}` });
    if (!ok) {
      p.cancel("No files were changed.");
      return 1;
    }
  }

  writeChanges(cwd, plan);

  const hints: string[] = [];
  if (hasDependency(project, "@tanstack/react-query") && !plugins.includes("tanstack-query")) {
    hints.push("This app uses TanStack Query. Add its Plugin with: npx react-devbelt add tanstack-query");
  }
  if (plugins.length === 0) {
    hints.push("Add Opt-in plugins later with: npx react-devbelt add");
  }
  p.outro(
    `Start your dev server; the toolbar shows at the bottom of the page.${hints.map((hint) => `\n   ${color.dim(hint)}`).join("")}`,
  );
  return 0;
}

async function changePlugins(
  cwd: string,
  options: {
    interactive: boolean;
    yes: boolean;
    install: boolean;
    add: OptInPlugin[];
    remove: OptInPlugin[];
  },
): Promise<number> {
  const removing = options.remove.length > 0;
  p.intro(color.inverse(` react-devbelt ${removing ? "remove" : "add"} `));

  const project = detectProject(cwd);
  if (!project) {
    p.cancel(`No package.json in ${cwd}. Run this from your app's folder.`);
    return 1;
  }
  if (!project.alreadyInstalled) {
    p.cancel("react-devbelt isn't in package.json. Set it up first with: npx react-devbelt init");
    return 1;
  }

  const current = currentPlugins(project);
  let add = options.add.filter((id) => !current.includes(id));
  let remove = options.remove.filter((id) => current.includes(id));
  for (const id of options.add.filter((id) => current.includes(id))) p.log.info(`${catalogEntry(id).label} is already in the Plugin list.`);
  for (const id of options.remove.filter((id) => !current.includes(id))) p.log.info(`${catalogEntry(id).label} isn't in the Plugin list.`);

  if (removing || options.add.length > 0) {
    if (!checkRequirements(project, add)) return 1;
  } else if (options.interactive) {
    const offered = OPT_IN_PLUGINS.filter((plugin) => available(project).includes(plugin) || current.includes(plugin.id));
    const picked = await p.multiselect({
      message: `Opt-in plugins ${color.dim("(space to toggle, enter to continue)")}`,
      required: false,
      initialValues: current,
      options: offered.map((plugin) => ({ value: plugin.id, label: plugin.label, hint: plugin.hint })),
    });
    if (p.isCancel(picked)) {
      p.cancel("Nothing changed.");
      return 0;
    }
    add = picked.filter((id) => !current.includes(id));
    remove = current.filter((id) => !picked.includes(id));
  } else {
    p.cancel(`Name the plugins to add: npx react-devbelt add <${available(project).map((plugin) => plugin.id).join("|")}>`);
    return 1;
  }

  if (add.length === 0 && remove.length === 0) {
    p.outro("Nothing to change.");
    return 0;
  }

  let queryClient: ClientSite | undefined;
  if (add.includes("tanstack-query")) {
    const chosen = await chooseClient(project, options.interactive);
    if (typeof chosen === "symbol") {
      p.cancel("Nothing changed.");
      return 0;
    }
    queryClient = chosen;
  }

  const plan = planPlugins(project, { add, remove }, { queryClient });
  const installs = options.install && plan.install.length > 0 ? [installCommand(project.packageManager, plan.install)] : [];
  const uninstalls = options.install && plan.uninstall.length > 0 ? [uninstallCommand(project.packageManager, plan.uninstall)] : [];
  p.note(describe(project, plan, [...installs, ...uninstalls]), "Plan");

  if (options.interactive) {
    const go = await p.confirm({ message: "Apply these changes?", initialValue: true });
    if (p.isCancel(go) || !go) {
      p.cancel("Nothing changed.");
      return 0;
    }
  }

  for (const [bin, args] of installs) {
    const ok = await runCommand(project.cwd, bin, args, { running: `Installing with ${bin}`, done: `Installed ${plan.install.join(", ")}` });
    if (!ok) {
      p.cancel("No files were changed.");
      return 1;
    }
  }

  writeChanges(cwd, plan);

  for (const [bin, args] of uninstalls) {
    if (options.interactive) {
      const go = await p.confirm({ message: `Uninstall ${plan.uninstall.join(", ")}?`, initialValue: true });
      if (p.isCancel(go) || !go) continue;
    }
    const ok = await runCommand(project.cwd, bin, args, { running: `Uninstalling with ${bin}`, done: `Uninstalled ${plan.uninstall.join(", ")}` });
    if (!ok) {
      p.cancel("The files are updated, but the uninstall didn't finish.");
      return 1;
    }
  }

  const hints: string[] = [];
  if (add.includes("tanstack-query")) {
    hints.push("TanStack Query's write Agent tools are off. Turn them on with tanstackQuery(client, { agent: { write: true } }).");
  }
  p.outro(`Restart your dev server if the toolbar doesn't update.${hints.map((hint) => `\n   ${color.dim(hint)}`).join("")}`);
  return 0;
}

function writeChanges(cwd: string, plan: Plan): void {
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
}

function describe(project: Project, plan: Plan, commands: [string, string[]][]): string {
  const lines = [
    `${color.dim("Framework")}        ${plan.setup}`,
    `${color.dim("React")}            ${project.reactVersion ?? "unknown"}`,
    `${color.dim("Package manager")}  ${project.packageManager}`,
    "",
  ];
  for (const [bin, args] of commands) {
    lines.push(`${args[0] === "remove" || args[0] === "uninstall" ? color.red("-") : color.green("+")} ${bin} ${args.join(" ")}`);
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
