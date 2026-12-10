// The Opt-in plugins `init`, `add` and `remove` know about, and the client module that carries the list.

export type OptInPlugin = "storage" | "breakpoint" | "capture" | "tanstack-query";

export type CatalogPlugin = {
  id: OptInPlugin;
  label: string;
  hint: string;
  /** the factory the Plugin list calls */
  factory: string;
  /** Package plugins: the npm package that exports `factory` */
  package?: string;
  /** offered only when the app depends on this */
  requires?: string;
};

export const OPT_IN_PLUGINS: readonly CatalogPlugin[] = [
  { id: "storage", label: "Storage", hint: "localStorage, sessionStorage and cookies, secrets Redacted", factory: "storage" },
  { id: "breakpoint", label: "Breakpoint", hint: "current breakpoint and width, outline toggle", factory: "breakpoint" },
  { id: "capture", label: "Capture", hint: "screenshots and screen recording", factory: "capture" },
  {
    id: "tanstack-query",
    label: "TanStack Query",
    hint: "queries and mutations from your QueryClient",
    factory: "tanstackQuery",
    package: "devbelt-plugin-tanstack-query",
    requires: "@tanstack/react-query",
  },
];

export function isOptInPlugin(id: string): id is OptInPlugin {
  return OPT_IN_PLUGINS.some((plugin) => plugin.id === id);
}

export function catalogEntry(id: OptInPlugin): CatalogPlugin {
  return OPT_IN_PLUGINS.find((plugin) => plugin.id === id)!;
}

/** The import line that brings a Package plugin's factory in. Built-in ones come from "react-devbelt/plugins". */
export function packageImport(plugin: CatalogPlugin): string {
  return `import { ${plugin.factory} } from "${plugin.package}";`;
}

/** How the Plugin list calls a Plugin. `queryClient` is the identifier TanStack Query gets. */
export function pluginCall(plugin: CatalogPlugin, queryClient?: string): string {
  return plugin.id === "tanstack-query" ? `${plugin.factory}(${queryClient ?? "queryClient"})` : `${plugin.factory}()`;
}

/** The QueryClient the generated module imports: `import { name } from "path";`. */
export type ClientImport = { name: string; importLine: string | undefined };

/**
 * `devbelt.tsx`: builds the plugin list once at module level and exports a
 * client component that renders the toolbar with it. A server layout can't pass
 * plugins (they hold functions) to `<DevBelt>`, so it renders this instead.
 *
 * `production` is the expression that is true in a production build, so the
 * bundler drops the plugins there: `process.env.NODE_ENV === "production"`, or
 * `import.meta.env.PROD` in Vite.
 *
 * TanStack Query is left out unless `queryClient` says where the client comes from.
 */
export function devbeltModule(
  plugins: readonly OptInPlugin[],
  options: { production: string; useClient: boolean; queryClient?: ClientImport },
): string {
  const ordered = OPT_IN_PLUGINS.filter(
    (plugin) => plugins.includes(plugin.id) && (plugin.id !== "tanstack-query" || options.queryClient),
  );
  const builtIn = ordered.filter((plugin) => !plugin.package);
  const imports = ["defaultPlugins", ...builtIn.map((plugin) => plugin.factory)].sort().join(", ");
  const extra = [
    ...ordered.filter((plugin) => plugin.package).map(packageImport),
    ...(options.queryClient?.importLine ? [options.queryClient.importLine] : []),
  ];
  const calls = ["...defaultPlugins()", ...ordered.map((plugin) => pluginCall(plugin, options.queryClient?.name))].join(", ");
  return `${options.useClient ? '"use client";\n\n' : ""}import { DevBelt } from "react-devbelt";
import { ${imports} } from "react-devbelt/plugins";
${extra.map((line) => `${line}\n`).join("")}
// Built once, at module level. Add or configure tools here:
// https://github.com/ArtifactyNight/react-devbelt#-choosing-and-configuring-plugins
const plugins = ${options.production} ? [] : [${calls}];

export function DevBeltToolbar() {
  return <DevBelt plugins={plugins} />;
}
`;
}
