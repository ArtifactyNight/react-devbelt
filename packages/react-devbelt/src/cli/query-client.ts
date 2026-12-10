// Finds the app's TanStack Query `QueryClient`, so `add tanstack-query` can pass it to the Plugin.
// Reads files only.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export type ClientSite = {
  /** relative to the project folder */
  file: string;
  /** the variable it is assigned to, when it is a module-level declaration */
  name: string | undefined;
  /**
   * `exported`: `export const x = new QueryClient(` at module level.
   * `unexported`: the same without `export`; importable once `export` is added.
   * `inline`: anywhere else (inside a component, `useState(() => new QueryClient())`).
   */
  kind: "exported" | "unexported" | "inline";
  /** index of `new QueryClient(` in the file */
  index: number;
  /** 1-based, for messages */
  line: number;
};

const SKIP = new Set(["node_modules", "dist", "build", "out", "coverage"]);
const SOURCE = /\.(?:tsx?|jsx?|mjs)$/;
const DECLARATION = /^(export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*new QueryClient\s*\(/;

export function findQueryClients(cwd: string): ClientSite[] {
  const sites: ClientSite[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (SOURCE.test(entry.name) && !/\.(?:test|spec|d)\.[^.]+$/.test(entry.name)) {
        sites.push(...classify(relative(cwd, path).split("\\").join("/"), readFileSync(path, "utf8")));
      }
    }
  };
  walk(cwd);
  return sites;
}

export function classify(file: string, source: string): ClientSite[] {
  const sites: ClientSite[] = [];
  for (const match of source.matchAll(/new QueryClient\s*\(/g)) {
    const lineStart = source.lastIndexOf("\n", match.index) + 1;
    const declaration = source.slice(lineStart).match(DECLARATION);
    const line = source.slice(0, match.index).split("\n").length;
    sites.push({
      file,
      name: declaration?.[2],
      kind: declaration ? (declaration[1] ? "exported" : "unexported") : "inline",
      index: match.index,
      line,
    });
  }
  return sites;
}

/** The path `from` imports `file` with: relative, no extension, forward slashes. */
export function importPath(from: string, file: string): string {
  let path = relative(dirname(from), file).split("\\").join("/").replace(/\.(?:tsx?|jsx?|mjs)$/, "");
  if (!path.startsWith(".")) path = `./${path}`;
  return path;
}

/** Adds `export ` to the declaration at `site`. */
export function exportDeclaration(source: string, site: ClientSite): string {
  const lineStart = source.lastIndexOf("\n", site.index) + 1;
  if (source.startsWith("export", lineStart)) return source;
  return `${source.slice(0, lineStart)}export ${source.slice(lineStart)}`;
}

/** A hand-written snippet for when the CLI can't wire the client itself. */
export function clientInstructions(site: ClientSite | undefined, listFile: string | undefined): string {
  const call = 'tanstackQuery(queryClient) from "devbelt-plugin-tanstack-query"';
  if (!site) {
    return `No QueryClient found. Create one at module level and export it (\`export const queryClient = new QueryClient();\`), then add ${call} to the Plugin list${listFile ? ` in ${listFile}` : ""}.`;
  }
  if (site.kind === "inline") {
    return `The QueryClient in ${site.file}:${site.line} is created inside a component, so it can't be imported. Render the toolbar in that component instead, with the list built once per client:\n\n  const plugins = useMemo(() => [...defaultPlugins(), tanstackQuery(queryClient)], [queryClient]);\n  <DevBelt plugins={plugins} />`;
  }
  return `Pass the QueryClient from ${site.file}:${site.line} to ${call} in the Plugin list${listFile ? ` in ${listFile}` : ""}.`;
}
