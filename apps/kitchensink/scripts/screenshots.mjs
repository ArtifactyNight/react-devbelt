// Takes a screenshot of every scene below from the kitchen sink.
//
//   pnpm screenshots                  all scenes
//   pnpm screenshots network console  only these
//   pnpm screenshots:readme           retake the README's pictures into docs/images/
//
// PNGs go to apps/kitchensink/screenshots/.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const readme = process.argv.includes("--readme");
const out = fileURLToPath(new URL(readme ? "../../../docs/images/" : "../screenshots/", import.meta.url));
// The scenes README.md shows.
const readmeScenes = ["network", "console", "viewport", "tanstack-query", "settings"];

// 1200×750 at 1.5x gives 1800×1125, the size of docs/images.
const viewport = { width: 1200, height: 750 };
const scale = 1.5;

const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
const tool = (page, name) => page.locator('[data-dock="toolbar"]').getByRole("button", { name }).click();

/** Press page buttons and wait until the Network demo reports each answer. */
async function requests(page) {
  const status = page.getByTestId("network-status");
  for (const [button, answer] of [
    ["GET 200", "GET todos → 200"],
    ["404", "GET missing → 404"],
    ["500", "GET fail → 500"],
    ["POST with a token", "POST login → 200"],
  ]) {
    await click(page, button);
    await status.getByText(answer).waitFor();
  }
}

// Add a scene: a file name and the steps that lead to the picture.
const scenes = {
  toolbar: async () => {},
  network: async (page) => {
    await requests(page);
    await tool(page, "Network requests");
  },
  console: async (page) => {
    for (const name of ["info", "warn", "error"]) await click(page, name);
    await tool(page, "Console errors and warnings");
  },
  storage: async (page) => {
    await click(page, "Write some values");
    await tool(page, "Storage");
  },
  "tanstack-query": async (page) => {
    await click(page, "Run a mutation");
    await tool(page, "TanStack Query");
  },
  viewport: async (page) => {
    await tool(page, "Mobile");
    await page.frameLocator("iframe").getByRole("heading", { level: 1 }).waitFor();
  },
  settings: async (page) => {
    await tool(page, "More tools");
    await page.getByRole("dialog").waitFor();
  },
  collapsed: async (page) => {
    await tool(page, "Hide dev tools");
  },
  "docked-left": {
    storage: { "devbelt:dock": { edge: "left", ratio: 0.5 } },
    steps: async () => {},
  },
};

const named = process.argv.slice(2).filter((arg) => arg !== "--readme");
const wanted = named.length ? named : readme ? readmeScenes : Object.keys(scenes);
const unknown = wanted.filter((name) => !(name in scenes));
if (unknown.length) {
  console.error(`Unknown scene: ${unknown.join(", ")}. Scenes: ${Object.keys(scenes).join(", ")}`);
  process.exit(1);
}

await mkdir(out, { recursive: true });
const server = await createServer({ root, server: { port: 5199, forwardConsole: false }, logLevel: "warn" });
let browser;
let failed = 0;

try {
  await server.listen();
  browser = await chromium.launch();

  for (const name of wanted) {
    const scene = scenes[name];
    const { steps, storage = {} } = typeof scene === "function" ? { steps: scene } : scene;
    // A new context per scene: no saved layout or log leaks from one picture into the next.
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: scale,
      colorScheme: "light",
    });
    try {
      await context.addInitScript((entries) => {
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value));
      }, storage);
      // The demo/worst-case switch is for people trying the app, not for pictures.
      // An init script reaches the Viewport's framed page too.
      await context.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          const style = document.createElement("style");
          style.textContent = '[aria-label="Data set"] { display: none !important }';
          document.head.append(style);
        });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      await page.goto(server.resolvedUrls.local[0], { waitUntil: "networkidle" });
      await page.locator('[data-dock="toolbar"]').waitFor();
      await steps(page);
      await page.evaluate(() => window.scrollTo(0, 0)); // clicking a page button may have scrolled
      await page.mouse.move(0, 0); // no hover fill or tooltip in the picture
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}${name}.png` });
      console.log(`✓ ${name}`);
    } catch (error) {
      failed++;
      console.error(`✗ ${name}: ${error.message.split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

console.log(`Saved to ${out}`);
process.exit(failed ? 1 : 0);
