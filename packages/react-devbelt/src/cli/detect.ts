// Reads a project folder and works out how react-devbelt should be set up there.
// No prompts and no writes: everything here is a plain function of the files on disk.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type PackageManager = "pnpm" | "yarn" | "bun" | "npm";

export type Framework =
  | { kind: "next"; version: string | undefined; router: "app" | "pages" }
  | { kind: "react"; bundler: "vite" | "cra" | "other" };

export type Project = {
  cwd: string;
  pkg: PackageJson;
  packageManager: PackageManager;
  reactVersion: string | undefined;
  framework: Framework;
  /** `src/` holds the app (src/app, src/pages or src/main.tsx) */
  usesSrc: boolean;
  typescript: boolean;
  alreadyInstalled: boolean;
};

type PackageJson = {
  name?: string;
  packageManager?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

export function readPackageJson(cwd: string): PackageJson | undefined {
  const file = join(cwd, "package.json");
  if (!existsSync(file)) return undefined;
  return JSON.parse(readFileSync(file, "utf8")) as PackageJson;
}

function dependencyRange(pkg: PackageJson, name: string): string | undefined {
  return pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
}

/** The installed version if node_modules has it, else the version in package.json's range. */
export function resolveVersion(
  cwd: string,
  pkg: PackageJson,
  name: string,
): string | undefined {
  // walk node_modules folders by hand: require.resolve also reads NODE_PATH, which
  // npx and pnpm set to their own stores, and would report their copy instead
  for (let dir = cwd; ; ) {
    const file = join(dir, "node_modules", name, "package.json");
    if (existsSync(file)) {
      const installed = JSON.parse(readFileSync(file, "utf8")) as { version?: string };
      if (installed.version) return installed.version;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const range = dependencyRange(pkg, name);
  return range?.match(/\d+(\.\d+){0,2}/)?.[0];
}

/** Compares dotted versions; missing parts count as 0. `atLeast("16.4.6", "16.3")` is true. */
export function atLeast(version: string, minimum: string): boolean {
  const a = version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const b = minimum.split(".").map((part) => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return true;
}

const LOCKFILES: [string, PackageManager][] = [
  ["pnpm-lock.yaml", "pnpm"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["yarn.lock", "yarn"],
  ["package-lock.json", "npm"],
];

export function detectPackageManager(
  cwd: string,
  pkg: PackageJson,
  userAgent = process.env.npm_config_user_agent,
): PackageManager {
  const declared = pkg.packageManager?.split("@")[0];
  if (declared === "pnpm" || declared === "yarn" || declared === "bun" || declared === "npm") {
    return declared;
  }
  // walk up so a package inside a workspace finds the root lockfile
  for (let dir = cwd; ; ) {
    for (const [file, manager] of LOCKFILES) {
      if (existsSync(join(dir, file))) return manager;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // `pnpm dlx` / `bunx` / `yarn dlx` set this; plain `npx` says npm
  const agent = userAgent?.split("/")[0];
  if (agent === "pnpm" || agent === "yarn" || agent === "bun") return agent;
  return "npm";
}

export function detectFramework(cwd: string, pkg: PackageJson): Framework {
  if (dependencyRange(pkg, "next")) {
    const appRouter = ["app", "src/app"].some((dir) => existsSync(join(cwd, dir)));
    return {
      kind: "next",
      version: resolveVersion(cwd, pkg, "next"),
      router: appRouter ? "app" : "pages",
    };
  }
  if (dependencyRange(pkg, "vite")) return { kind: "react", bundler: "vite" };
  if (dependencyRange(pkg, "react-scripts")) return { kind: "react", bundler: "cra" };
  return { kind: "react", bundler: "other" };
}

export function detectProject(cwd: string): Project | undefined {
  const pkg = readPackageJson(cwd);
  if (!pkg) return undefined;
  const framework = detectFramework(cwd, pkg);
  const usesSrc =
    framework.kind === "next"
      ? existsSync(join(cwd, "src", framework.router))
      : existsSync(join(cwd, "src"));
  return {
    cwd,
    pkg,
    packageManager: detectPackageManager(cwd, pkg),
    reactVersion: resolveVersion(cwd, pkg, "react"),
    framework,
    usesSrc,
    typescript:
      existsSync(join(cwd, "tsconfig.json")) || Boolean(dependencyRange(pkg, "typescript")),
    alreadyInstalled: Boolean(dependencyRange(pkg, "react-devbelt")),
  };
}

/** The first of `candidates` (relative to cwd) that exists. */
export function findFile(cwd: string, candidates: string[]): string | undefined {
  return candidates.find((file) => existsSync(join(cwd, file)));
}

export function installCommand(
  manager: PackageManager,
  packages: readonly string[] = ["react-devbelt"],
): [string, string[]] {
  switch (manager) {
    case "pnpm":
      return ["pnpm", ["add", "-D", ...packages]];
    case "yarn":
      return ["yarn", ["add", "-D", ...packages]];
    case "bun":
      return ["bun", ["add", "-d", ...packages]];
    case "npm":
      return ["npm", ["install", "-D", ...packages]];
  }
}

export function uninstallCommand(manager: PackageManager, packages: readonly string[]): [string, string[]] {
  return manager === "npm" ? ["npm", ["uninstall", ...packages]] : [manager, ["remove", ...packages]];
}
