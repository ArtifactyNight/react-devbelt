// Turns a detected Project into the file changes `init` will make. Still no writes.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { atLeast, findFile, type Project } from "./detect";
import { devbeltModule, type OptInPlugin } from "./plugins";
import {
  addDevBeltBeside,
  addDevBeltToEntry,
  addDevBeltToLayout,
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

/**
 * What the host file (layout, _app or entry) renders. With no opt-in plugins,
 * `<DevBelt />`. With some, a generated `devbelt.tsx` in `moduleDir` holding the
 * list, and `<DevBeltToolbar />` imported from it.
 */
function toolbarMount(
  project: Project,
  plan: Plan,
  plugins: readonly OptInPlugin[],
  host: string,
  moduleDir: string,
  production: string,
): Mount {
  if (plugins.length === 0) return DEVBELT_MOUNT;
  const file = join(moduleDir, `devbelt.${project.typescript ? "tsx" : "jsx"}`);
  if (existsSync(join(project.cwd, file))) {
    plan.manual.push({
      file,
      instruction: `This file already exists, so it was left as is. Add ${plugins.map((id) => `${id}()`).join(", ")} from "react-devbelt/plugins" to its plugin list.`,
    });
  } else {
    plan.changes.push({
      file,
      kind: "create",
      summary: `toolbar with ${plugins.join(", ")}`,
      content: devbeltModule(plugins, {
        production,
        useClient: project.framework.kind === "next",
      }),
    });
  }
  let path = relative(dirname(host), file).replace(/\.[jt]sx$/, "").split("\\").join("/");
  if (!path.startsWith(".")) path = `./${path}`;
  return { tag: "DevBeltToolbar", importLine: `import { DevBeltToolbar } from "${path}";` };
}

export function planInit(project: Project, plugins: readonly OptInPlugin[] = []): Plan {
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
        const mount = toolbarMount(project, plan, plugins, layout, join(src, "app"), production);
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
      const mount = toolbarMount(project, plan, plugins, host, src, production);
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
    const mount = toolbarMount(project, plan, plugins, entry, dirname(entry), production);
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
