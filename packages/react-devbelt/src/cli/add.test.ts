import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { detectProject, installCommand, uninstallCommand } from "./detect";
import { currentPlugins, planInit, planPlugins } from "./plan";
import {
  addNamedImport,
  addToPluginList,
  findPluginList,
  listedFactories,
  removeFromPluginList,
  removeNamedImport,
} from "./plugin-list";
import { devbeltModule } from "./plugins";
import { classify, findQueryClients } from "./query-client";

describe("findPluginList", () => {
  it("splits entries, including options with nested brackets, strings and regexes", () => {
    const source = `const plugins = [...defaultPlugins(), storage({ pattern: /[a-z]]/i, label: "a,b" }), capture()];`;
    const list = findPluginList(source)!;
    expect(list.entries.map((entry) => entry.text)).toEqual([
      "...defaultPlugins()",
      'storage({ pattern: /[a-z]]/i, label: "a,b" })',
      "capture()",
    ]);
    expect(listedFactories(list)).toEqual(["storage", "capture"]);
  });

  it("is undefined without a list and null with two", () => {
    expect(findPluginList(`const x = [1, 2];`)).toBeUndefined();
    expect(findPluginList(`a = [...defaultPlugins()]; b = [...defaultPlugins()];`)).toBeNull();
    expect(findPluginList(`a = [...defaultPlugins(), storage(`)).toBeNull();
  });
});

describe("addToPluginList", () => {
  it("appends on one line", () => {
    expect(addToPluginList(`const p = [...defaultPlugins()];`, "storage()")).toBe(
      `const p = [...defaultPlugins(), storage()];`,
    );
  });

  it("appends on its own line in a multi-line list, keeping a trailing comma", () => {
    const source = `const p = [\n  ...defaultPlugins(),\n  storage(),\n];`;
    expect(addToPluginList(source, "capture()")).toBe(`const p = [\n  ...defaultPlugins(),\n  storage(),\n  capture(),\n];`);
  });

  it("is idempotent and never rewrites an entry with options", () => {
    const source = `const p = [...defaultPlugins(), storage({ redact: false })];`;
    expect(addToPluginList(source, "storage()")).toBe(source);
  });
});

describe("removeFromPluginList", () => {
  it("removes an entry and its separator, keeping defaultPlugins", () => {
    expect(removeFromPluginList(`[...defaultPlugins(), storage(), capture()]`, "storage")).toBe(
      `[...defaultPlugins(), capture()]`,
    );
    expect(removeFromPluginList(`[\n  ...defaultPlugins(),\n  storage({ a: 1 }),\n]`, "storage")).toBe(
      `[\n  ...defaultPlugins(),\n]`,
    );
    expect(removeFromPluginList(`[...defaultPlugins(), storage()]`, "storage")).toBe(`[...defaultPlugins()]`);
  });
});

describe("named imports", () => {
  it("adds sorted, removes, and drops an empty import", () => {
    const source = `import { defaultPlugins } from "react-devbelt/plugins";\n`;
    const added = addNamedImport(source, "capture", "react-devbelt/plugins");
    expect(added).toBe(`import { capture, defaultPlugins } from "react-devbelt/plugins";\n`);
    expect(removeNamedImport(added, "capture", "react-devbelt/plugins")).toBe(source);
    expect(removeNamedImport(`import { tanstackQuery } from "devbelt-plugin-tanstack-query";\nx;\n`, "tanstackQuery", "devbelt-plugin-tanstack-query")).toBe(
      "x;\n",
    );
  });

  it("adds a new import line in the file's style", () => {
    expect(addNamedImport(`import a from 'a'\n`, "storage", "react-devbelt/plugins")).toBe(
      `import a from 'a'\nimport { storage } from 'react-devbelt/plugins'\n`,
    );
  });
});

describe("classify QueryClient", () => {
  it("tells exported, unexported and inline clients apart", () => {
    const sites = classify(
      "src/x.tsx",
      `export const queryClient = new QueryClient();\nconst other: QueryClient = new QueryClient({});\nfunction P() {\n  const [c] = useState(() => new QueryClient());\n}\n`,
    );
    expect(sites.map(({ name, kind, line }) => ({ name, kind, line }))).toEqual([
      { name: "queryClient", kind: "exported", line: 1 },
      { name: "other", kind: "unexported", line: 2 },
      { name: undefined, kind: "inline", line: 4 },
    ]);
  });
});

describe("package commands", () => {
  it("installs and uninstalls with each manager", () => {
    expect(installCommand("pnpm", ["devbelt-plugin-tanstack-query"])).toEqual(["pnpm", ["add", "-D", "devbelt-plugin-tanstack-query"]]);
    expect(uninstallCommand("npm", ["x"])).toEqual(["npm", ["uninstall", "x"]]);
    expect(uninstallCommand("yarn", ["x"])).toEqual(["yarn", ["remove", "x"]]);
  });
});

describe("devbeltModule with TanStack Query", () => {
  it("imports the client and the package", () => {
    const out = devbeltModule(["storage", "tanstack-query"], {
      production: "import.meta.env.PROD",
      useClient: false,
      queryClient: { name: "queryClient", importLine: 'import { queryClient } from "../lib/query";' },
    });
    expect(out).toContain('import { defaultPlugins, storage } from "react-devbelt/plugins";');
    expect(out).toContain('import { tanstackQuery } from "devbelt-plugin-tanstack-query";\nimport { queryClient } from "../lib/query";');
    expect(out).toContain("[...defaultPlugins(), storage(), tanstackQuery(queryClient)]");
  });

  it("leaves TanStack Query out without a client", () => {
    expect(devbeltModule(["tanstack-query"], { production: "x", useClient: false })).not.toContain("tanstack");
  });
});

describe("planPlugins", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function project(files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), "devbelt-add-"));
    dirs.push(dir);
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), content);
    }
    return dir;
  }

  const nextPkg = (extra: Record<string, string> = {}) =>
    JSON.stringify({ dependencies: { next: "16.4.0", react: "19.2.0", ...extra }, devDependencies: { "react-devbelt": "0.7.0" } });
  const generated = devbeltModule(["storage"], { production: 'process.env.NODE_ENV === "production"', useClient: true });

  it("adds to and removes from a generated devbelt.tsx", () => {
    const dir = project({ "package.json": nextPkg(), "tsconfig.json": "{}", "app/layout.tsx": "<body />", "app/devbelt.tsx": generated });
    const info = detectProject(dir)!;
    expect(currentPlugins(info)).toEqual(["storage"]);

    const plan = planPlugins(info, { add: ["capture"], remove: ["storage"] });
    expect(plan.manual).toEqual([]);
    const content = plan.changes[0]!.content!;
    expect(content).toContain('import { capture, defaultPlugins } from "react-devbelt/plugins";');
    expect(content).toContain("[...defaultPlugins(), capture()]");
    expect(plan.install).toEqual([]);
  });

  it("creates devbelt.tsx when the layout renders a bare DevBelt", () => {
    const dir = project({
      "package.json": nextPkg(),
      "tsconfig.json": "{}",
      "next.config.ts": `import { withDevBelt } from "react-devbelt/next";\nexport default withDevBelt({});\n`,
      "app/layout.tsx": `import { DevBelt } from "react-devbelt";\nexport default ({ children }) => <html><body>{children}<DevBelt /></body></html>;\n`,
    });
    const plan = planPlugins(detectProject(dir)!, { add: ["breakpoint"], remove: [] });
    const files = Object.fromEntries(plan.changes.map((change) => [change.file, change.content]));
    expect(files["app/devbelt.tsx"]).toContain("breakpoint()");
    expect(files["app/layout.tsx"]).toContain("<DevBeltToolbar />");
  });

  it("leaves a hand-configured DevBelt to a manual step", () => {
    const dir = project({
      "package.json": nextPkg(),
      "app/layout.tsx": `import { plugins } from "./p";\nexport default () => <body><DevBelt plugins={plugins} /></body>;\n`,
    });
    const plan = planPlugins(detectProject(dir)!, { add: ["storage"], remove: [] });
    expect(plan.changes).toEqual([]);
    expect(plan.manual[0]?.file).toBe("app/layout.tsx");
  });

  it("wires TanStack Query to an exported client and installs the package", () => {
    const dir = project({
      "package.json": nextPkg({ "@tanstack/react-query": "5.0.0" }),
      "tsconfig.json": "{}",
      "app/layout.tsx": "<body />",
      "app/devbelt.tsx": generated,
      "lib/query.ts": `import { QueryClient } from "@tanstack/react-query";\nconst queryClient = new QueryClient();\n`,
    });
    const info = detectProject(dir)!;
    const [site] = findQueryClients(dir);
    const plan = planPlugins(info, { add: ["tanstack-query"], remove: [] }, { queryClient: site });
    const files = Object.fromEntries(plan.changes.map((change) => [change.file, change.content]));
    expect(files["lib/query.ts"]).toContain("export const queryClient = new QueryClient();");
    expect(files["app/devbelt.tsx"]).toContain('import { queryClient } from "../lib/query";');
    expect(files["app/devbelt.tsx"]).toContain('import { tanstackQuery } from "devbelt-plugin-tanstack-query";');
    expect(files["app/devbelt.tsx"]).toContain("storage(), tanstackQuery(queryClient)]");
    expect(plan.install).toEqual(["devbelt-plugin-tanstack-query"]);
  });

  it("removes TanStack Query, its imports, and plans the uninstall", () => {
    const module = `import { DevBelt } from "react-devbelt";\nimport { defaultPlugins } from "react-devbelt/plugins";\nimport { tanstackQuery } from "devbelt-plugin-tanstack-query";\nimport { queryClient } from "../lib/query";\n\nconst plugins = [...defaultPlugins(), tanstackQuery(queryClient)];\n`;
    const dir = project({
      "package.json": JSON.stringify({
        dependencies: { next: "16.4.0", react: "19.2.0", "@tanstack/react-query": "5" },
        devDependencies: { "react-devbelt": "0.7.0", "devbelt-plugin-tanstack-query": "0.1.0" },
      }),
      "app/layout.tsx": "<body />",
      "app/devbelt.tsx": module,
    });
    const plan = planPlugins(detectProject(dir)!, { add: [], remove: ["tanstack-query"] });
    const content = plan.changes[0]!.content!;
    expect(content).not.toContain("tanstack");
    expect(content).not.toContain("queryClient");
    expect(content).toContain("[...defaultPlugins()]");
    expect(plan.uninstall).toEqual(["devbelt-plugin-tanstack-query"]);
  });

  it("uses a client declared above the list in a Vite entry", () => {
    const entry = `import "react-devbelt/install";\nimport { QueryClient } from "@tanstack/react-query";\nimport { DevBelt } from "react-devbelt";\nimport { defaultPlugins } from "react-devbelt/plugins";\n\nconst queryClient = new QueryClient();\nconst plugins = [...defaultPlugins()];\nroot.render(<><App /><DevBelt plugins={plugins} /></>);\n`;
    const dir = project({
      "package.json": JSON.stringify({
        dependencies: { react: "19.2.0", "@tanstack/react-query": "5" },
        devDependencies: { vite: "8", "react-devbelt": "0.7.0" },
      }),
      "src/main.tsx": entry,
    });
    const [site] = findQueryClients(dir);
    const plan = planPlugins(detectProject(dir)!, { add: ["tanstack-query"], remove: [] }, { queryClient: site });
    expect(plan.manual).toEqual([]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0]!.content).toContain("[...defaultPlugins(), tanstackQuery(queryClient)]");
  });

  it("gives a manual step for a client created inside a component", () => {
    const dir = project({
      "package.json": nextPkg({ "@tanstack/react-query": "5" }),
      "app/layout.tsx": "<body />",
      "app/devbelt.tsx": generated,
      "app/providers.tsx": `export function P() {\n  const [queryClient] = useState(() => new QueryClient());\n}\n`,
    });
    const [site] = findQueryClients(dir);
    const plan = planPlugins(detectProject(dir)!, { add: ["tanstack-query"], remove: [] }, { queryClient: site });
    expect(plan.manual[0]?.instruction).toContain("useMemo");
    expect(plan.install).toEqual(["devbelt-plugin-tanstack-query"]);
  });

  it("lets a rerun of init add to an existing devbelt.tsx", () => {
    const dir = project({
      "package.json": nextPkg(),
      "tsconfig.json": "{}",
      "next.config.ts": `export default {};\n`,
      "app/layout.tsx": `import { DevBeltToolbar } from "./devbelt";\nexport default ({ children }) => <html><body>{children}<DevBeltToolbar /></body></html>;\n`,
      "app/devbelt.tsx": generated,
    });
    const plan = planInit(detectProject(dir)!, ["capture"]);
    expect(plan.manual).toEqual([]);
    expect(plan.changes.find((change) => change.file === "app/devbelt.tsx")?.content).toContain("storage(), capture()]");
  });
});
