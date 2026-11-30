// `npx react-devbelt upgrade`: moves react-devbelt, and the first-party Package
// plugins the project uses, to their latest versions with the project's package manager.

import type { PackageManager, Project } from "./detect";
import { atLeast, resolveVersion } from "./detect";

/** Packages `upgrade` looks after. Third-party Package plugins are left to their authors. */
export const UPGRADABLE = ["react-devbelt", "devbelt-plugin-tanstack-query"] as const;

export const CHANGELOG_URL =
  "https://github.com/ArtifactyNight/react-devbelt/blob/main/packages/react-devbelt/CHANGELOG.md";

export type Release = {
  version: string;
  peerDependencies?: Record<string, string>;
};

export type Upgrade = {
  name: string;
  current: string | undefined;
  latest: string;
  dev: boolean;
  /** 0.x minor or any major bump: may break, read the changelog */
  breaking: boolean;
};

export type UpgradePlan = {
  upgrades: Upgrade[];
  /** installed packages already on the latest version */
  current: { name: string; version: string }[];
  /** peers the new versions need that the project doesn't have, e.g. `React 19.2 or newer` */
  warnings: string[];
};

/** Installed packages from {@link UPGRADABLE}, with the section of package.json each sits in. */
export function installedPackages(project: Project): { name: string; current: string | undefined; dev: boolean }[] {
  return UPGRADABLE.flatMap((name) => {
    const dev = project.pkg.devDependencies?.[name] !== undefined;
    if (!dev && project.pkg.dependencies?.[name] === undefined) return [];
    return [{ name, current: resolveVersion(project.cwd, project.pkg, name), dev }];
  });
}

export function planUpgrade(project: Project, releases: Record<string, Release>): UpgradePlan {
  const plan: UpgradePlan = { upgrades: [], current: [], warnings: [] };
  for (const { name, current, dev } of installedPackages(project)) {
    const release = releases[name];
    if (!release) continue;
    if (current && atLeast(current, release.version)) {
      plan.current.push({ name, version: current });
      continue;
    }
    plan.upgrades.push({ name, current, latest: release.version, dev, breaking: isBreaking(current, release.version) });
  }
  // a peer upgraded in the same run counts at its new version
  const after = new Map(plan.upgrades.map((upgrade) => [upgrade.name, upgrade.latest]));
  for (const upgrade of plan.upgrades) {
    for (const [peer, range] of Object.entries(releases[upgrade.name]?.peerDependencies ?? {})) {
      const installed = after.get(peer) ?? resolveVersion(project.cwd, project.pkg, peer);
      const minimum = range.match(/\d+(\.\d+){0,2}/)?.[0];
      // optional peers (next) only matter when the project has them
      if (!installed || !minimum || atLeast(installed, minimum)) continue;
      plan.warnings.push(`${upgrade.name} ${upgrade.latest} needs ${peer} ${minimum} or newer; this project has ${installed}.`);
    }
  }
  return plan;
}

/** On 0.x a minor bump can break, like a major one. An unknown current version counts as breaking. */
export function isBreaking(current: string | undefined, latest: string): boolean {
  if (!current) return true;
  const [aMajor = 0, aMinor = 0] = current.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const [bMajor = 0, bMinor = 0] = latest.split(".").map((part) => Number.parseInt(part, 10) || 0);
  if (bMajor !== aMajor) return true;
  return bMajor === 0 && bMinor !== aMinor;
}

/** One install command per package.json section, so each package stays where it was. */
export function upgradeCommands(manager: PackageManager, upgrades: Upgrade[]): [string, string[]][] {
  const commands: [string, string[]][] = [];
  for (const dev of [true, false]) {
    const specs = upgrades.filter((upgrade) => upgrade.dev === dev).map((upgrade) => `${upgrade.name}@${upgrade.latest}`);
    if (specs.length === 0) continue;
    const verb = manager === "npm" ? "install" : "add";
    const flag = dev ? [manager === "bun" ? "-d" : "-D"] : [];
    commands.push([manager, [verb, ...flag, ...specs]]);
  }
  return commands;
}

/** The registry npm, pnpm and yarn were told to use, else the public one. */
export function registryUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.npm_config_registry || "https://registry.npmjs.org").replace(/\/+$/, "");
}

/** The `latest` release of each package. Throws if the registry can't be reached. */
export async function fetchReleases(
  names: string[],
  registry = registryUrl(),
  fetcher: typeof fetch = fetch,
): Promise<Record<string, Release>> {
  const entries = await Promise.all(
    names.map(async (name) => {
      const response = await fetcher(`${registry}/${name}/latest`, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`Couldn't read ${name} from ${registry} (HTTP ${response.status}).`);
      const release = (await response.json()) as Release;
      return [name, { version: release.version, peerDependencies: release.peerDependencies }] as const;
    }),
  );
  return Object.fromEntries(entries);
}
