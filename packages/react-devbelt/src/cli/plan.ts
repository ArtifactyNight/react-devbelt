// Turns a detected Project into the file changes `init`, `add` and `remove` will make. Still no writes.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { atLeast, findFile, type Project } from "./detect";
import {
  addNamedImport,
  addToPluginList,
  findPluginList,
  listedFactories,
  removeFromPluginList,
  removeLoneImport,
  removeNamedImport,
  usesIdentifier,
} from "./plugin-list";
import {
  catalogEntry,
  type ClientImport,
  devbeltModule,
  OPT_IN_PLUGINS,
  type OptInPlugin,
  packageImport,
  pluginCall,
} from "./plugins";
import { type ClientSite, clientInstructions, exportDeclaration, importPath } from "./query-client";
import {
  addDevBeltBeside,
  addDevBeltToEntry,
  addDevBeltToLayout,
  addImport,
  addInstallImport,
  DEVBELT_MOUNT,
  type Mount,
  wrapNextConfig,
} from "./transform";

export type Change = {
  /** relative to the project folder */
  file: string;
  kind: "create" | "edit";
  /** what it does, for the summary */
  summary: string;
  /** the new file text; `undefined` for an edit that is already in place */
  content: string | undefined;
};

export type ManualStep = { file: string | undefined; instruction: string };

export type Plan = {
  setup: string;
  changes: Change[];
  manual: ManualStep[];
};

const EXTENSIONS = ["tsx", "ts", "jsx", "js"];

function candidates(dir: string, name: string, extensions = EXTENSIONS): string[] {
  return extensions.map((ext) => join(dir, `${name}.${ext}`));
}

/** Reads `file`, applies `edit`, and records the change or a manual step. */
function editFile(
  project: Project,
  plan: Plan,
  file: string,
  summary: string,
  edit: (source: string) => string | null,
  manual: string,
): void {
  const source = readFileSync(join(project.cwd, file), "utf8");
  const next = edit(source);
  if (next === null) plan.manual.push({ file, instruction: manual });
  else plan.changes.push({ file, kind: "edit", summary, content: next === source ? undefined : next });
}

/** Where TanStack Query's client comes from, decided by the CLI before planning. */
export type PluginOptions = { queryClient?: ClientSite | undefined };

/**
 * The identifier the Plugin list passes to `tanstackQuery()`, and the import that
 * brings it into `listFile`. `undefined` (with a manual step) when it can't be wired:
 * no importable client, a client declared after the list, or an import that would
 * be circular because the client lives in the host file that imports `listFile`.
 */
function resolveClient(
  plan: Plan,
  site: ClientSite | undefined,
  listFile: string,
  listStart: number | undefined,
  host: string | undefined,
): ClientImport | undefined {
  if (!site?.name || site.kind === "inline") {
    plan.manual.push({ file: site?.file, instruction: clientInstructions(site, listFile) });
    return undefined;
  }
  if (site.file === listFile) {
    if (listStart !== undefined && site.index < listStart) return { name: site.name, importLine: undefined };
    plan.manual.push({
      file: listFile,
      instruction: `Declare the QueryClient before the Plugin list, then add tanstackQuery(${site.name}) from "devbelt-plugin-tanstack-query" to it.`,
    });
    return undefined;
  }
  if (site.file === host) {
    plan.manual.push({
      file: site.file,
      instruction: `The QueryClient lives in ${site.file}, which renders the toolbar, so importing it into ${listFile} would be circular. Move it to its own module and export it, or build the Plugin list in ${site.file}.`,
    });
    return undefined;
  }
  return { name: site.name, importLine: `import { ${site.name} } from "${importPath(listFile, site.file)}";` };
}

/** Adds `export` to an unexported module-level client, so `resolveClient`'s import works. */
function exportClient(project: Project, plan: Plan, site: ClientSite): void {
  if (site.kind !== "unexported") return;
  const source = readFileSync(join(project.cwd, site.file), "utf8");
  plan.changes.push({ file: site.file, kind: "edit", summary: `export ${site.name}`, content: exportDeclaration(source, site) });
}

/** Adds and removes Plugins in the Plugin list already in `file`. */
function editPluginList(
  project: Project,
  plan: Plan,
  file: string,
  host: string | undefined,
  edits: { add: readonly OptInPlugin[]; remove: readonly OptInPlugin[] },
  options: PluginOptions,
): void {
  const source = readFileSync(join(project.cwd, file), "utf8");
  let next: string | null = source;
  const added: string[] = [];
  const removed: string[] = [];
  for (const id of edits.add) {
    const plugin = catalogEntry(id);
    let call = pluginCall(plugin);
    if (plugin.id === "tanstack-query") {
      if (listedFactories(findPluginList(next) ?? { start: 0, end: 0, entries: [] }).includes(plugin.factory)) continue;
      const client = resolveClient(plan, options.queryClient, file, findPluginList(next)?.start, host);
      if (!client) continue;
      // same file: used by name, no export needed (and a second change to this file would clash)
      if (client.importLine && options.queryClient) {
        exportClient(project, plan, options.queryClient);
        next = addImport(next, client.importLine);
      }
      call = pluginCall(plugin, client.name);
    }
    next = plugin.package ? addImport(next, packageImport(plugin)) : addNamedImport(next, plugin.factory, "react-devbelt/plugins");
    next = addToPluginList(next, call);
    if (next === null) break;
    added.push(id);
  }
  for (const id of edits.remove) {
    if (next === null) break;
    const plugin = catalogEntry(id);
    const list = findPluginList(next);
    const entry = list?.entries.find((item) => item.text.startsWith(`${plugin.factory}(`));
    const argument = entry?.text.match(/^[\w$]+\(\s*([A-Za-z_$][\w$]*)\s*[,)]/)?.[1];
    next = removeFromPluginList(next, plugin.factory);
    if (next === null) break;
    if (!usesIdentifier(next, plugin.factory)) {
      next = removeNamedImport(next, plugin.factory, plugin.package ?? "react-devbelt/plugins");
    }
    if (argument && !usesIdentifier(next, argument)) next = removeLoneImport(next, argument);
    removed.push(id);
  }
  if (next === null) {
    const words = [
      ...edits.add.map((id) => `add ${pluginCall(catalogEntry(id))}`),
      ...edits.remove.map((id) => `remove ${catalogEntry(id).factory}()`),
    ];
    plan.manual.push({ file, instruction: `Couldn't edit the Plugin list here safely. By hand: ${words.join(", ")}.` });
    return;
  }
  const summary = [added.length ? `add ${added.join(", ")}` : "", removed.length ? `remove ${removed.join(", ")}` : ""]
    .filter(Boolean)
    .join(", ");
  plan.changes.push({ file, kind: "edit", summary: summary || "Plugin list", content: next === source ? undefined : next });
}

/**
 * What the host file (layout, _app or entry) renders. With no opt-in plugins,
 * `<DevBelt />`. With some, a generated `devbelt.tsx` in `moduleDir` holding the
 * list, and `<DevBeltToolbar />` imported from it. An existing `devbelt.tsx` gets
 * the picked plugins added to its Plugin list.
 */
function toolbarMount(
  project: Project,
  plan: Plan,
  plugins: readonly OptInPlugin[],
  host: string,
  moduleDir: string,
  production: string,
  options: PluginOptions,
): Mount {
  if (plugins.length === 0) return DEVBELT_MOUNT;
  const existing = findFile(project.cwd, candidates(moduleDir, "devbelt"));
  const file = existing ?? join(moduleDir, `devbelt.${project.typescript ? "tsx" : "jsx"}`);
  if (existing) {
    editPluginList(project, plan, existing, host, { add: plugins, remove: [] }, options);
  } else {
    const client = plugins.includes("tanstack-query")
      ? resolveClient(plan, options.queryClient, file, undefined, host)
      : undefined;
    if (client && options.queryClient) exportClient(project, plan, options.queryClient);
    plan.changes.push({
      file,
      kind: "create",
      summary: `toolbar with ${plugins.filter((id) => id !== "tanstack-query" || client).join(", ") || "the default tools"}`,
      content: devbeltModule(plugins, {
        production,
        useClient: project.framework.kind === "next",
        queryClient: client,
      }),
    });
  }
  return { tag: "DevBeltToolbar", importLine: `import { DevBeltToolbar } from "${importPath(host, file)}";` };
}

export function planInit(project: Project, plugins: readonly OptInPlugin[] = [], options: PluginOptions = {}): Plan {
  const { framework } = project;
  const ts = project.typescript;
  const src = project.usesSrc ? "src" : "";
  const plan: Plan = { setup: "", changes: [], manual: [] };
  const toolbar = plugins.length > 0 ? "<DevBeltToolbar />" : "<DevBelt />";

  if (framework.kind === "next") {
    // unknown version (e.g. "latest" or "canary") is treated as current
    const injects = framework.version === undefined || atLeast(framework.version, "16.3");
    plan.setup = `Next.js${framework.version ? ` ${framework.version}` : ""} · ${framework.router === "app" ? "App" : "Pages"} Router`;
    const production = 'process.env.NODE_ENV === "production"';

    if (injects) {
      const config = findFile(project.cwd, ["next.config.ts", "next.config.mjs", "next.config.js", "next.config.cjs"]);
      if (config) {
        editFile(
          project,
          plan,
          config,
          "wrap the config with withDevBelt",
          wrapNextConfig,
          'Wrap the exported config: `withDevBelt(config)` from "react-devbelt/next".',
        );
      } else {
        const file = ts ? "next.config.ts" : "next.config.mjs";
        plan.changes.push({
          file,
          kind: "create",
          summary: "new config with withDevBelt",
          content: `import { withDevBelt } from "react-devbelt/next";\n\nexport default withDevBelt({});\n`,
        });
      }
    } else if (framework.version && atLeast(framework.version, "15.3")) {
      const existing = findFile(project.cwd, candidates(src, "instrumentation-client", ["ts", "js"]));
      if (existing) {
        editFile(project, plan, existing, "start capturing before hydration", addInstallImport, "");
      } else {
        plan.changes.push({
          file: join(src, `instrumentation-client.${ts ? "ts" : "js"}`),
          kind: "create",
          summary: "start capturing before hydration",
          content: 'import "react-devbelt/install";\n',
        });
      }
    } else {
      plan.manual.push({
        file: undefined,
        instruction:
          'Next.js before 15.3 has no instrumentation-client. Add `import "react-devbelt/install";` to the top of a client component that loads on every page.',
      });
    }

    if (framework.router === "app") {
      const layout = findFile(project.cwd, candidates(join(src, "app"), "layout"));
      if (layout) {
        const mount = toolbarMount(project, plan, plugins, layout, join(src, "app"), production, options);
        editFile(
          project,
          plan,
          layout,
          `render ${toolbar} inside <body>`,
          (source) => addDevBeltToLayout(source, mount),
          `Render \`${toolbar}\` once, inside <body> after {children}.`,
        );
      } else {
        plan.manual.push({ file: undefined, instruction: `No root layout found. Render \`${toolbar}\` in it once you add one.` });
      }
    } else {
      const app = findFile(project.cwd, candidates(join(src, "pages"), "_app"));
      const host = app ?? join(src, "pages", `_app.${ts ? "tsx" : "jsx"}`);
      const mount = toolbarMount(project, plan, plugins, host, src, production, options);
      if (app) {
        editFile(
          project,
          plan,
          app,
          `render ${toolbar} next to the page`,
          (source) => addDevBeltBeside(source, "Component", mount),
          `Render \`${toolbar}\` next to \`<Component {...pageProps} />\`.`,
        );
      } else {
        const element = `<${mount.tag} />`;
        const body = `  return (\n    <>\n      <Component {...pageProps} />\n      ${element}\n    </>\n  );\n}\n`;
        plan.changes.push({
          file: host,
          kind: "create",
          summary: `custom App that renders ${toolbar}`,
          content: ts
            ? `import type { AppProps } from "next/app";\n${mount.importLine}\n\nexport default function App({ Component, pageProps }: AppProps) {\n${body}`
            : `${mount.importLine}\n\nexport default function App({ Component, pageProps }) {\n${body}`,
        });
      }
    }
    return plan;
  }

  plan.setup = { vite: "Vite + React", cra: "Create React App", other: "React" }[framework.bundler];
  const entry = findFile(project.cwd, [
    ...candidates("src", "main"),
    ...candidates("src", "index"),
    ...candidates("", "main"),
    ...candidates("", "index"),
  ]);
  if (entry) {
    // Vite apps rarely have @types/node, so `process` would not type-check there
    const production =
      framework.bundler === "vite" ? "import.meta.env.PROD" : 'process.env.NODE_ENV === "production"';
    const mount = toolbarMount(project, plan, plugins, entry, dirname(entry), production, options);
    editFile(
      project,
      plan,
      entry,
      `install import first, ${toolbar} beside <App />`,
      (source) => addDevBeltToEntry(source, mount),
      `Make \`import "react-devbelt/install";\` the first import, and render \`${toolbar}\` next to <App />.`,
    );
  } else {
    plan.manual.push({
      file: undefined,
      instruction: `Couldn't find the entry file. In it, make \`import "react-devbelt/install";\` the first import and render \`${toolbar}\` next to <App />.`,
    });
  }
  return plan;
}

/** The file that renders the toolbar and the folder its `devbelt.tsx` goes in, as `init` places them. */
function locateHost(project: Project): { host: string | undefined; moduleDir: string } {
  const src = project.usesSrc ? "src" : "";
  if (project.framework.kind === "next") {
    if (project.framework.router === "app") {
      return { host: findFile(project.cwd, candidates(join(src, "app"), "layout")), moduleDir: join(src, "app") };
    }
    return { host: findFile(project.cwd, candidates(join(src, "pages"), "_app")), moduleDir: src };
  }
  const entry = findFile(project.cwd, [
    ...candidates("src", "main"),
    ...candidates("src", "index"),
    ...candidates("", "main"),
    ...candidates("", "index"),
  ]);
  return { host: entry, moduleDir: entry ? dirname(entry) : "src" };
}

/** The file that holds the Plugin list, if any. `list: null` when it is there but unreadable. */
function locatePluginList(project: Project): { file: string; host: string | undefined; readable: boolean } | undefined {
  const { host, moduleDir } = locateHost(project);
  const files = [...candidates(moduleDir, "devbelt"), ...(host ? [host] : [])];
  for (const file of files) {
    if (!existsSync(join(project.cwd, file))) continue;
    const list = findPluginList(readFileSync(join(project.cwd, file), "utf8"));
    if (list !== undefined) return { file, host, readable: list !== null };
  }
  return undefined;
}

/** Opt-in plugins already in the Plugin list. Empty when there is no list. */
export function currentPlugins(project: Project): OptInPlugin[] {
  const found = locatePluginList(project);
  if (!found?.readable) return [];
  const list = findPluginList(readFileSync(join(project.cwd, found.file), "utf8"));
  const factories = list ? listedFactories(list) : [];
  return OPT_IN_PLUGINS.filter((plugin) => factories.includes(plugin.factory)).map((plugin) => plugin.id);
}

export function hasDependency(project: Project, name: string): boolean {
  return Boolean(project.pkg.dependencies?.[name] ?? project.pkg.devDependencies?.[name]);
}

export type PluginPlan = Plan & {
  /** packages to install before the files are written */
  install: string[];
  /** packages no longer used once the files are written */
  uninstall: string[];
};

/**
 * `add` and `remove`: edits the Plugin list in place. With no Plugin list yet (a
 * bare `<DevBelt />`), adding falls back to `init`'s plan, which creates `devbelt.tsx`.
 */
export function planPlugins(
  project: Project,
  edits: { add: readonly OptInPlugin[]; remove: readonly OptInPlugin[] },
  options: PluginOptions = {},
): PluginPlan {
  const packages = (ids: readonly OptInPlugin[]) =>
    ids.map((id) => catalogEntry(id).package).filter((name) => name !== undefined);
  const found = locatePluginList(project);
  let plan: Plan;
  if (found?.readable) {
    plan = { setup: "", changes: [], manual: [] };
    editPluginList(project, plan, found.file, found.host, edits, options);
  } else if (found) {
    plan = { setup: "", changes: [], manual: [] };
    plan.manual.push({
      file: found.file,
      instruction: `Couldn't read the Plugin list here. By hand: ${[
        ...edits.add.map((id) => `add ${pluginCall(catalogEntry(id))}`),
        ...edits.remove.map((id) => `remove ${catalogEntry(id).factory}()`),
      ].join(", ")}.`,
    });
  } else if (edits.add.length === 0) {
    plan = { setup: "", changes: [], manual: [] };
  } else {
    const { host } = locateHost(project);
    const hostSource = host ? readFileSync(join(project.cwd, host), "utf8") : "";
    if (/<DevBelt\b[^>]*\bplugins\s*=/.test(hostSource)) {
      plan = { setup: "", changes: [], manual: [] };
      plan.manual.push({
        file: host,
        instruction: `This file passes its own plugins to <DevBelt>, and no list starting with ...defaultPlugins() was found. Add ${edits.add.map((id) => pluginCall(catalogEntry(id))).join(", ")} to it by hand.`,
      });
    } else {
      plan = planInit(project, edits.add, options);
    }
  }
  plan.setup ||= setupName(project);
  return {
    ...plan,
    install: packages(edits.add).filter((name) => !hasDependency(project, name)),
    uninstall: packages(edits.remove).filter((name) => hasDependency(project, name)),
  };
}

function setupName(project: Project): string {
  const { framework } = project;
  if (framework.kind === "next") {
    return `Next.js${framework.version ? ` ${framework.version}` : ""} · ${framework.router === "app" ? "App" : "Pages"} Router`;
  }
  return { vite: "Vite + React", cra: "Create React App", other: "React" }[framework.bundler];
}
