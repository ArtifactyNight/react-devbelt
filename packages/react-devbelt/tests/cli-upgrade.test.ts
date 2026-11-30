import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { detectProject } from "../src/cli/detect";
import { fetchReleases, isBreaking, planUpgrade, registryUrl, upgradeCommands, type Upgrade } from "../src/cli/upgrade";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function project(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "devbelt-upgrade-"));
  dirs.push(dir);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
  const detected = detectProject(dir);
  if (!detected) throw new Error("no package.json");
  return detected;
}

const installed = (name: string, version: string) => ({
  [`node_modules/${name}/package.json`]: JSON.stringify({ name, version }),
});

describe("planUpgrade", () => {
  it("upgrades installed packages that are behind and skips the rest", () => {
    const app = project({
      "package.json": JSON.stringify({
        dependencies: { react: "^19.0.0", "devbelt-plugin-tanstack-query": "^0.1.1" },
        devDependencies: { "react-devbelt": "^0.2.0" },
      }),
      ...installed("react", "19.3.1"),
      ...installed("react-devbelt", "0.2.0"),
      ...installed("devbelt-plugin-tanstack-query", "0.1.1"),
    });
    const plan = planUpgrade(app, {
      "react-devbelt": { version: "0.3.0", peerDependencies: { react: ">=19" } },
      "devbelt-plugin-tanstack-query": { version: "0.1.1" },
    });
    expect(plan.upgrades).toEqual([
      { name: "react-devbelt", current: "0.2.0", latest: "0.3.0", dev: true, breaking: true },
    ]);
    expect(plan.current).toEqual([{ name: "devbelt-plugin-tanstack-query", version: "0.1.1" }]);
    expect(plan.warnings).toEqual([]);
  });

  it("warns when the new version needs a newer peer the project has", () => {
    const app = project({
      "package.json": JSON.stringify({ devDependencies: { "react-devbelt": "^0.2.0", react: "^19.0.0" } }),
      ...installed("react", "19.0.0"),
      ...installed("react-devbelt", "0.2.0"),
    });
    const plan = planUpgrade(app, {
      "react-devbelt": { version: "0.2.1", peerDependencies: { react: ">=19.2", next: ">=16" } },
    });
    expect(plan.upgrades[0]?.breaking).toBe(false);
    expect(plan.warnings).toEqual(["react-devbelt 0.2.1 needs react 19.2 or newer; this project has 19.0.0."]);
  });
});

it("checks a peer upgraded in the same run at its new version", () => {
  const app = project({
    "package.json": JSON.stringify({
      dependencies: { "devbelt-plugin-tanstack-query": "0.1.0" },
      devDependencies: { "react-devbelt": "0.2.0" },
    }),
  });
  const plan = planUpgrade(app, {
    "react-devbelt": { version: "0.3.0" },
    "devbelt-plugin-tanstack-query": { version: "0.2.0", peerDependencies: { "react-devbelt": ">=0.3.0" } },
  });
  expect(plan.upgrades.map((upgrade) => upgrade.name)).toEqual(["react-devbelt", "devbelt-plugin-tanstack-query"]);
  expect(plan.warnings).toEqual([]);
});

describe("isBreaking", () => {
  it("treats 0.x minors and majors as breaking", () => {
    expect(isBreaking("0.2.0", "0.2.5")).toBe(false);
    expect(isBreaking("0.2.0", "0.3.0")).toBe(true);
    expect(isBreaking("1.2.0", "1.9.0")).toBe(false);
    expect(isBreaking("1.2.0", "2.0.0")).toBe(true);
    expect(isBreaking(undefined, "0.3.0")).toBe(true);
  });
});

describe("upgradeCommands", () => {
  const upgrade = (name: string, dev: boolean): Upgrade => ({ name, current: "0.1.0", latest: "0.2.0", dev, breaking: true });

  it("keeps each package in its package.json section", () => {
    const upgrades = [upgrade("react-devbelt", true), upgrade("devbelt-plugin-tanstack-query", false)];
    expect(upgradeCommands("pnpm", upgrades)).toEqual([
      ["pnpm", ["add", "-D", "react-devbelt@0.2.0"]],
      ["pnpm", ["add", "devbelt-plugin-tanstack-query@0.2.0"]],
    ]);
    expect(upgradeCommands("npm", upgrades.slice(0, 1))).toEqual([["npm", ["install", "-D", "react-devbelt@0.2.0"]]]);
    expect(upgradeCommands("bun", upgrades.slice(0, 1))).toEqual([["bun", ["add", "-d", "react-devbelt@0.2.0"]]]);
  });
});

describe("fetchReleases", () => {
  it("reads the latest release from the configured registry", async () => {
    const fetcher = vi.fn(async () => Response.json({ version: "0.3.0", peerDependencies: { react: ">=19" }, readme: "…" }));
    const releases = await fetchReleases(["react-devbelt"], registryUrl({ npm_config_registry: "https://npm.example.com/" }), fetcher);
    expect(fetcher).toHaveBeenCalledWith("https://npm.example.com/react-devbelt/latest", expect.anything());
    expect(releases).toEqual({ "react-devbelt": { version: "0.3.0", peerDependencies: { react: ">=19" } } });
  });

  it("throws when the registry says no", async () => {
    const fetcher = vi.fn(async () => new Response("", { status: 404 }));
    await expect(fetchReleases(["react-devbelt"], "https://registry.npmjs.org", fetcher)).rejects.toThrow("HTTP 404");
  });
});
