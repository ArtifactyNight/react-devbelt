import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { atLeast, detectPackageManager, detectProject } from "../src/cli/detect";
import { planInit } from "../src/cli/plan";
import { devbeltModule } from "../src/cli/plugins";
import {
  addDevBeltBeside,
  addDevBeltToEntry,
  addDevBeltToLayout,
  addInstallImport,
  wrapNextConfig,
} from "../src/cli/transform";

describe("wrapNextConfig", () => {
  it("wraps a named config and imports withDevBelt", () => {
    const out = wrapNextConfig(
      `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {};\n\nexport default nextConfig;\n`,
    );
    expect(out).toBe(
      `import type { NextConfig } from "next";\nimport { withDevBelt } from "react-devbelt/next";\n\nconst nextConfig: NextConfig = {};\n\nexport default withDevBelt(nextConfig);\n`,
    );
  });

  it("wraps an inline object and other wrappers", () => {
    expect(wrapNextConfig(`export default {\n  reactStrictMode: true,\n};\n`)).toContain(
      `export default withDevBelt({\n  reactStrictMode: true,\n});`,
    );
    expect(wrapNextConfig(`export default withMDX(withNextIntl(config))`)).toContain(
      "export default withDevBelt(withMDX(withNextIntl(config)));",
    );
  });

  it("leaves a wrapped config alone and gives up on what it can't read", () => {
    const wrapped = `import { withDevBelt } from "react-devbelt/next";\nexport default withDevBelt({});\n`;
    expect(wrapNextConfig(wrapped)).toBe(wrapped);
    expect(wrapNextConfig(`module.exports = { reactStrictMode: true };\n`)).toBeNull();
    expect(wrapNextConfig(`export default function config() { return {}; }\n`)).toBeNull();
  });
});

describe("addDevBeltToLayout", () => {
  it("renders DevBelt as the last child of body", () => {
    const out = addDevBeltToLayout(
      `import "./globals.css";\n\nexport default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>\n        {children}\n      </body>\n    </html>\n  );\n}\n`,
    );
    expect(out).toContain(`import "./globals.css";\nimport { DevBelt } from "react-devbelt";\n`);
    expect(out).toContain(`        {children}\n        <DevBelt />\n      </body>`);
  });

  it("handles body on one line and returns null without a body", () => {
    expect(addDevBeltToLayout(`const x = <body>{children}</body>;`)).toContain(
      "<body>{children}<DevBelt /></body>",
    );
    expect(addDevBeltToLayout(`export default function X() { return null; }`)).toBeNull();
  });
});

describe("addDevBeltToEntry", () => {
  it("adds the install import first and DevBelt beside App inside StrictMode", () => {
    const out = addDevBeltToEntry(
      `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App.tsx";\n\ncreateRoot(document.getElementById("root")!).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n);\n`,
    );
    expect(out?.startsWith(`import "react-devbelt/install";\nimport { StrictMode }`)).toBe(true);
    expect(out).toContain(`import App from "./App.tsx";\nimport { DevBelt } from "react-devbelt";`);
    expect(out).toContain(`    <App />\n    <DevBelt />\n  </StrictMode>`);
  });

  it("wraps App in a fragment when it has no JSX parent", () => {
    expect(addDevBeltToEntry(`root.render(<App />);`)).toContain("root.render(<><App /><DevBelt /></>);");
    expect(addDevBeltToEntry(`root.render(\n  <App />\n);`)).toContain(
      "  <>\n    <App />\n    <DevBelt />\n  </>",
    );
  });

  it("is idempotent and null without an App element", () => {
    const once = addDevBeltToEntry(`root.render(<App />);`)!;
    expect(addDevBeltToEntry(once)).toBe(once);
    expect(addDevBeltToEntry(`root.render(<Router />);`)).toBeNull();
  });
});

describe("pages router and instrumentation", () => {
  it("adds DevBelt beside Component in _app", () => {
    expect(
      addDevBeltBeside(
        `export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n`,
        "Component",
      ),
    ).toContain("return <><Component {...pageProps} /><DevBelt /></>;");
  });

  it("puts the install import after a use client directive", () => {
    expect(addInstallImport(`"use client";\nimport x from "y";\n`)).toBe(
      `"use client";\nimport "react-devbelt/install";\nimport x from "y";\n`,
    );
  });
});

describe("opt-in plugins", () => {
  const toolbar = { tag: "DevBeltToolbar", importLine: 'import { DevBeltToolbar } from "./devbelt";' };

  it("generates a module with the picked plugins in a fixed order", () => {
    const out = devbeltModule(["capture", "storage"], {
      production: 'process.env.NODE_ENV === "production"',
      useClient: true,
    });
    expect(out.startsWith('"use client";\n')).toBe(true);
    expect(out).toContain('import { capture, defaultPlugins, storage } from "react-devbelt/plugins";');
    expect(out).toContain(
      'const plugins = process.env.NODE_ENV === "production" ? [] : [...defaultPlugins(), storage(), capture()];',
    );
    expect(devbeltModule(["breakpoint"], { production: "import.meta.env.PROD", useClient: false })).not.toContain(
      "use client",
    );
  });

  it("renders the generated toolbar in a layout", () => {
    const out = addDevBeltToLayout(`export default ({ children }) => <html><body>{children}</body></html>;\n`, toolbar);
    expect(out).toContain("<body>{children}<DevBeltToolbar /></body>");
    expect(out?.startsWith('import { DevBeltToolbar } from "./devbelt";')).toBe(true);
  });

  it("swaps a bare DevBelt from an earlier run for the toolbar", () => {
    const before = `import { DevBelt } from "react-devbelt";\n\nexport default ({ children }) => (\n  <body>\n    {children}\n    <DevBelt />\n  </body>\n);\n`;
    const out = addDevBeltToLayout(before, toolbar)!;
    expect(out).not.toContain("react-devbelt\"");
    expect(out).toContain('import { DevBeltToolbar } from "./devbelt";');
    expect(out).toContain("    <DevBeltToolbar />\n");
    expect(addDevBeltToLayout(out, toolbar)).toBe(out);
  });

  it("leaves a hand-configured DevBelt alone", () => {
    const source = `const x = <body><DevBelt plugins={plugins} /></body>;`;
    expect(addDevBeltToLayout(source, toolbar)).toBe(source);
  });
});

describe("detection", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function project(files: Record<string, string>): string {
    const dir = mkdtempSync(join(tmpdir(), "devbelt-init-"));
    dirs.push(dir);
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), content);
    }
    return dir;
  }

  it("compares versions", () => {
    expect(atLeast("16.4.6", "16.3")).toBe(true);
    expect(atLeast("16.2.9", "16.3")).toBe(false);
    expect(atLeast("19", "19")).toBe(true);
    expect(atLeast("18.3.1", "19")).toBe(false);
  });

  it("finds the package manager from packageManager, lockfile, then user agent", () => {
    const dir = project({ "package.json": "{}", "yarn.lock": "" });
    expect(detectPackageManager(dir, { packageManager: "pnpm@10.0.0" })).toBe("pnpm");
    expect(detectPackageManager(dir, {})).toBe("yarn");
  });

  it("plans a Next 16 App Router project in src/", () => {
    const dir = project({
      "package.json": JSON.stringify({ dependencies: { next: "^16.4.0", react: "^19.2.0" } }),
      "tsconfig.json": "{}",
      "next.config.ts": `const nextConfig = {};\nexport default nextConfig;\n`,
      "src/app/layout.tsx": `export default function L({ children }) {\n  return (\n    <html>\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
    });
    const plan = planInit(detectProject(dir)!);
    expect(plan.manual).toEqual([]);
    expect(plan.changes.map((change) => change.file)).toEqual(["next.config.ts", "src/app/layout.tsx"]);
  });

  it("creates instrumentation-client on Next 15.3", () => {
    const dir = project({
      "package.json": JSON.stringify({ dependencies: { next: "15.3.2", react: "19.0.0" } }),
      "app/layout.jsx": `export default ({ children }) => <html><body>{children}</body></html>;\n`,
    });
    const plan = planInit(detectProject(dir)!);
    expect(plan.changes[0]).toMatchObject({
      file: "instrumentation-client.js",
      kind: "create",
      content: 'import "react-devbelt/install";\n',
    });
  });

  it("plans a generated toolbar module beside the layout", () => {
    const dir = project({
      "package.json": JSON.stringify({ dependencies: { next: "16.4.0", react: "19.2.0" } }),
      "tsconfig.json": "{}",
      "next.config.ts": `export default {};\n`,
      "app/layout.tsx": `export default ({ children }) => <html><body>{children}</body></html>;\n`,
    });
    const plan = planInit(detectProject(dir)!, ["storage"]);
    expect(plan.changes.map((change) => change.file)).toEqual(["next.config.ts", "app/devbelt.tsx", "app/layout.tsx"]);
    expect(plan.changes[2]?.content).toContain('import { DevBeltToolbar } from "./devbelt";');
  });

  it("points a pages/_app at a module one folder up", () => {
    const dir = project({
      "package.json": JSON.stringify({ dependencies: { next: "16.4.0", react: "19.2.0" } }),
      "pages/index.jsx": "export default () => null;\n",
    });
    const plan = planInit(detectProject(dir)!, ["capture"]);
    const app = plan.changes.find((change) => change.file === "pages/_app.jsx");
    expect(app?.content).toContain('import { DevBeltToolbar } from "../devbelt";');
    expect(plan.changes.some((change) => change.file === "devbelt.jsx")).toBe(true);
  });

  it("plans a Vite entry", () => {
    const dir = project({
      "package.json": JSON.stringify({ dependencies: { react: "19.1.0" }, devDependencies: { vite: "8" } }),
      "src/main.tsx": `import App from "./App";\nroot.render(<App />);\n`,
    });
    const plan = planInit(detectProject(dir)!);
    expect(plan.setup).toBe("Vite + React");
    expect(plan.changes[0]?.file).toBe("src/main.tsx");
  });
});

describe("import style", () => {
  it("matches single quotes and no semicolons", () => {
    const out = addDevBeltToEntry(
      `import { StrictMode } from 'react'\nimport App from './App.tsx'\n\nroot.render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n)\n`,
    );
    expect(out).toContain(`import 'react-devbelt/install'\nimport { StrictMode }`);
    expect(out).toContain(`import App from './App.tsx'\nimport { DevBelt } from 'react-devbelt'\n`);
  });
});
