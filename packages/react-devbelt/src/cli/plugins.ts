// The opt-in Plugins `init` can add, and the client module that carries the list.

export const OPT_IN_PLUGINS = [
  { id: "storage", label: "Storage", hint: "localStorage, sessionStorage and cookies, secrets Redacted" },
  { id: "breakpoint", label: "Breakpoint", hint: "current breakpoint and width, outline toggle" },
  { id: "capture", label: "Capture", hint: "screenshots and screen recording" },
] as const;

export type OptInPlugin = (typeof OPT_IN_PLUGINS)[number]["id"];

export function isOptInPlugin(id: string): id is OptInPlugin {
  return OPT_IN_PLUGINS.some((plugin) => plugin.id === id);
}

/**
 * `devbelt.tsx`: builds the plugin list once at module level and exports a
 * client component that renders the toolbar with it. A server layout can't pass
 * plugins (they hold functions) to `<DevBelt>`, so it renders this instead.
 *
 * `production` is the expression that is true in a production build, so the
 * bundler drops the plugins there: `process.env.NODE_ENV === "production"`, or
 * `import.meta.env.PROD` in Vite.
 */
export function devbeltModule(
  plugins: readonly OptInPlugin[],
  options: { production: string; useClient: boolean },
): string {
  const ordered = OPT_IN_PLUGINS.map((plugin) => plugin.id).filter((id) => plugins.includes(id));
  const imports = ["defaultPlugins", ...ordered].sort().join(", ");
  const calls = ordered.map((id) => `${id}()`).join(", ");
  return `${options.useClient ? '"use client";\n\n' : ""}import { DevBelt } from "react-devbelt";
import { ${imports} } from "react-devbelt/plugins";

// Built once, at module level. Add or configure tools here:
// https://github.com/ArtifactyNight/react-devbelt#-choosing-and-configuring-plugins
const plugins = ${options.production} ? [] : [...defaultPlugins(), ${calls}];

export function DevBeltToolbar() {
  return <DevBelt plugins={plugins} />;
}
`;
}
