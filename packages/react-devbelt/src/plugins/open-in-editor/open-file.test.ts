// @vitest-environment jsdom

import { afterEach, expect, test, vi } from "vitest";

import {
  absolutePath,
  describeLocation,
  editorUrl,
  normalizeSourcePath,
  openSourceFile,
  openWithDevServer,
  pickSourceLocation,
  scriptUrlsFromFiber,
} from "./open-file";

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

const ok = (type = "text/plain") =>
  vi.fn(async () => new Response("", { status: 200, headers: { "content-type": type } }));

test("bundler prefixes, origins and queries are stripped from source paths", () => {
  expect(normalizeSourcePath("webpack-internal:///(app-pages-browser)/./src/Card.tsx")).toBe(
    "src/Card.tsx",
  );
  expect(normalizeSourcePath("turbopack://[project]/app/page.tsx")).toBe("app/page.tsx");
  expect(normalizeSourcePath("http://localhost:5173/src/App.tsx?t=123")).toBe("/src/App.tsx");
  expect(normalizeSourcePath("file:///Users/me/app/src/App.tsx")).toBe(
    "/Users/me/app/src/App.tsx",
  );
  expect(normalizeSourcePath("http://localhost:5173/@fs/Users/me/lib/x.tsx")).toBe(
    "/Users/me/lib/x.tsx",
  );
  expect(normalizeSourcePath("<anonymous>")).toBe("");
});

test("library code is skipped for the first frame of the app's own code", () => {
  const picked = pickSourceLocation({
    filePath: "/node_modules/.vite/deps/@ui-sdk_react.js",
    lineNumber: 900,
    columnNumber: 4,
    stack: [
      { fileName: "http://localhost:5173/node_modules/.vite/deps/x.js", lineNumber: 1 },
      { fileName: "http://localhost:5173/src/Form.tsx", lineNumber: 31, columnNumber: 7 },
    ],
  });
  expect(picked).toEqual({
    location: { file: "/src/Form.tsx", line: 31, column: 7 },
    skippedLibrary: true,
  });
});

test("an element's own source wins when it is app code", () => {
  expect(
    pickSourceLocation({ filePath: "src/Card.tsx", lineNumber: 18, columnNumber: 5 })?.location,
  ).toEqual({ file: "src/Card.tsx", line: 18, column: 5 });
  expect(pickSourceLocation({ filePath: null, lineNumber: null, columnNumber: null })).toBe(null);
});

test("paths from the project root need the root to become absolute", () => {
  expect(absolutePath("/src/App.tsx")).toBe(null);
  expect(absolutePath("/src/App.tsx", "/Users/me/app/")).toBe("/Users/me/app/src/App.tsx");
  expect(absolutePath("/Users/me/app/src/App.tsx")).toBe("/Users/me/app/src/App.tsx");
  expect(describeLocation({ file: "src/ui/Card.tsx", line: 18 })).toBe("Card.tsx:18");
});

test("each editor gets its own URL scheme", () => {
  const path = "/Users/me/my app/Card.tsx";
  expect(editorUrl("vscode", path, 18, 5)).toBe("vscode://file/Users/me/my%20app/Card.tsx:18:5");
  expect(editorUrl("cursor", path, 18)).toBe("cursor://file/Users/me/my%20app/Card.tsx:18:1");
  expect(editorUrl("zed", path)).toBe("zed://file/Users/me/my%20app/Card.tsx:1:1");
  expect(editorUrl("webstorm", path, 18, 5)).toBe(
    "webstorm://open?file=%2FUsers%2Fme%2Fmy%20app%2FCard.tsx&line=18&column=5",
  );
});

test("Vite's endpoint gets the line inside the file param, from the project root", async () => {
  const fetcher = ok();
  expect(await openWithDevServer({ file: "/src/App.tsx", line: 12, column: 3 }, { fetcher })).toBe(
    true,
  );
  expect(fetcher).toHaveBeenCalledWith(
    `/__open-in-editor?${new URLSearchParams({ file: "src/App.tsx:12:3" })}`,
  );
});

test("Next's endpoint is used, under its basePath, when the page is a Next app", async () => {
  document.head.append(
    Object.assign(document.createElement("script"), { src: "http://localhost/docs/_next/x.js" }),
  );
  const fetcher = ok();
  await openWithDevServer({ file: "app/page.tsx", line: 4 }, { fetcher });
  expect(fetcher).toHaveBeenCalledWith(
    `/docs/__nextjs_launch-editor?${new URLSearchParams({ file: "app/page.tsx", line1: "4", column1: "1" })}`,
  );
});

test("an HTML page or an error from the dev server means it did not open", async () => {
  expect(await openWithDevServer({ file: "a.tsx" }, { fetcher: ok("text/html") })).toBe(false);
  const missing = vi.fn(async () => new Response("", { status: 404 }));
  expect(await openWithDevServer({ file: "a.tsx" }, { fetcher: missing })).toBe(false);
  const offline = vi.fn(async () => {
    throw new TypeError("offline");
  });
  expect(await openWithDevServer({ file: "a.tsx" }, { fetcher: offline })).toBe(false);
});

test("a picked editor with a project root opens through its scheme, not the dev server", async () => {
  const fetcher = ok();
  const open = vi.fn();
  const result = await openSourceFile(
    { file: "/src/App.tsx", line: 2 },
    { editor: "cursor", root: "/Users/me/app", fetcher, open },
  );
  expect(result).toBe("opened");
  expect(fetcher).not.toHaveBeenCalled();
  expect(open).toHaveBeenCalledWith("cursor://file/Users/me/app/src/App.tsx:2:1");
});

test("without a dev server route, auto falls back to VS Code, or reports a missing root", async () => {
  const fetcher = vi.fn(async () => new Response("", { status: 404 }));
  const open = vi.fn();
  expect(
    await openSourceFile({ file: "src/App.tsx" }, { editor: "auto", root: "/r", fetcher, open }),
  ).toBe("opened");
  expect(open).toHaveBeenCalledWith("vscode://file/r/src/App.tsx:1:1");
  expect(await openSourceFile({ file: "src/App.tsx" }, { editor: "zed", fetcher, open })).toBe(
    "no-root",
  );
});

test("a bare file name from a source map resolves against the script that ran it", () => {
  const fiber = {
    _debugStack: {
      stack: [
        "Error: react-stack-top-frame",
        "    at exports.jsxDEV (http://localhost:5200/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=1:197:25)",
        "    at App (http://localhost:5200/src/app.tsx:441:24)",
      ].join("\n"),
    },
  };
  const picked = pickSourceLocation(
    {
      filePath: "app.tsx",
      lineNumber: 323,
      columnNumber: 14,
      componentName: "App",
      stack: [{ functionName: "h1" }, { functionName: "App", fileName: "app.tsx", lineNumber: 323 }],
    },
    scriptUrlsFromFiber(fiber),
  );
  expect(picked?.location).toEqual({ file: "/src/app.tsx", line: 323, column: 14 });
});
