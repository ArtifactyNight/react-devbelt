// Open the source file behind a grabbed element in the person's editor.
// The dev server opens it first: Vite (`/__open-in-editor`) and Next.js
// (`/__nextjs_launch-editor`) know the project root and which editor runs.
// Without one, an editor's URL scheme opens it, which needs an absolute path.

/** An editor the Belt can open through its URL scheme. */
export type EditorId = "vscode" | "cursor" | "zed" | "webstorm";

export type EditorChoice = "auto" | EditorId;

export const editors: readonly { id: EditorId; label: string }[] = [
  { id: "vscode", label: "VS Code" },
  { id: "cursor", label: "Cursor" },
  { id: "zed", label: "Zed" },
  { id: "webstorm", label: "WebStorm" },
];

export type SourceLocation = {
  /** Normalized: no bundler prefix, no query, e.g. `src/Card.tsx` or `/Users/me/app/src/Card.tsx`. */
  file: string;
  line?: number;
  column?: number;
};

/** A frame as React Grab reports it: the file may carry a bundler prefix. */
type Frame = {
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
  functionName?: string;
};

/**
 * Finds the script a component ran from, e.g. `http://localhost:5173/src/app.tsx`.
 * A source map may name its file relative to that script (`app.tsx`).
 */
export type ScriptUrlOf = (functionName: string) => string | undefined;

const STACK_LINE = /^\s*at (?:Object\.)?([^\s(]+) \((https?:\/\/[^)]+?):\d+:\d+\)$/;

/**
 * The script URL of each component, read from the stacks React keeps while
 * rendering in development (`_debugStack` on a fiber and its parents).
 */
export function scriptUrlsFromFiber(fiber: unknown): ScriptUrlOf {
  const urls = new Map<string, string>();
  let node = fiber as { _debugStack?: { stack?: string }; return?: unknown } | null;
  for (let depth = 0; node && depth < 200; depth++) {
    const stack = node._debugStack?.stack;
    if (typeof stack === "string") {
      for (const line of stack.split("\n")) {
        const match = STACK_LINE.exec(line);
        if (match && !urls.has(match[1])) urls.set(match[1], match[2]);
      }
    }
    node = node.return as typeof node;
  }
  return (name) => urls.get(name);
}

/**
 * A bare relative name (`app.tsx`, `ui/card.tsx`) is relative to the script
 * that ran it, so `app.tsx` from `/src/app.tsx` is `/src/app.tsx`.
 */
function resolveRelative(raw: string, scriptUrl: string | undefined): string {
  if (!scriptUrl || /^[a-z][a-z\d+.-]*:/i.test(raw) || raw.startsWith("/")) return raw;
  if (raw.startsWith("(") || raw.startsWith("_N_E") || scriptUrl.includes("/_next/")) return raw;
  try {
    return new URL(raw, scriptUrl).pathname;
  } catch {
    return raw;
  }
}

// Bundler and React prefixes in front of the real path, stripped in a loop.
const PREFIXES = [
  "webpack-internal:///",
  "webpack://",
  "turbopack://[project]/",
  "turbopack://",
  "rsc://React/Server/",
  "rsc://",
  "metro://",
  "/app-pages-browser/",
  "(app-pages-browser)/",
  "/(app-pages-browser)/",
  "_N_E/",
];

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Turns a bundler's file name into a path an editor can open. Empty when there is none. */
export function normalizeSourcePath(raw: string): string {
  let path = raw.trim();
  if (!path || path === "<anonymous>") return "";
  if (path.startsWith("about://React/")) {
    // about://React/Server/<path>
    const rest = path.slice("about://React/".length);
    path = rest.slice(rest.indexOf("/") + 1);
  }
  if (path.startsWith("http://") || path.startsWith("https://")) {
    try {
      path = new URL(path).pathname;
    } catch {
      // not a URL after all: keep it
    }
  }
  if (path.startsWith("file://")) path = `/${path.slice("file://".length).replace(/^\/+/, "")}`;
  for (let changed = true; changed; ) {
    changed = false;
    for (const prefix of PREFIXES) {
      if (path.startsWith(prefix)) {
        path = path.slice(prefix.length);
        changed = true;
      }
    }
  }
  path = path.replace(/[?#].*$/, "");
  // Vite serves files outside the root as /@fs/<absolute path>
  if (path.startsWith("/@fs/")) path = path.slice("/@fs".length);
  while (path.startsWith("./")) path = path.slice(2);
  return decode(path);
}

/** Code from a package, not from the app. */
const isLibraryPath = (path: string) =>
  /(^|[/\\])node_modules[/\\]/.test(path) || /[/\\]\.vite[/\\]deps/.test(path);

// Absolute file system paths, as opposed to paths from the project root that start with "/".
const ABSOLUTE_FS = /^(\/(Users|home|private|var|tmp|opt|root|mnt|Volumes|workspace|workspaces|srv)\/|[A-Za-z]:[\\/])/;

const isAbsoluteFsPath = (path: string, root?: string) =>
  ABSOLUTE_FS.test(path) || (!!root && path.startsWith(`${trimSlash(root)}/`));

const trimSlash = (path: string) => path.replace(/[\\/]+$/, "");

/** The path from the project root, e.g. `src/Card.tsx`. Absolute paths stay as they are. */
const fromRoot = (path: string, root?: string) =>
  isAbsoluteFsPath(path, root) ? path : path.replace(/^\/+/, "");

/** The absolute path, or null when it can't be known without the project root. */
export function absolutePath(path: string, root?: string): string | null {
  if (isAbsoluteFsPath(path, root)) return path;
  if (!root) return null;
  return `${trimSlash(root)}/${path.replace(/^\/+/, "")}`;
}

/**
 * Where to open for a grabbed element: its own source, or, when that is
 * library code, the first frame of the app's own code that rendered it.
 */
export function pickSourceLocation(
  context: {
    filePath: string | null;
    lineNumber: number | null;
    columnNumber: number | null;
    componentName?: string | null;
    stack?: readonly Frame[];
  },
  scriptUrlOf: ScriptUrlOf = () => undefined,
): { location: SourceLocation; skippedLibrary: boolean } | null {
  const stack = context.stack ?? [];
  const normalize = (raw: string, functionName?: string) =>
    normalizeSourcePath(resolveRelative(raw, functionName ? scriptUrlOf(functionName) : undefined));
  // the frame the element's own source came from names the component that ran it
  const ownFrame = stack.find((f) => f.fileName === context.filePath);
  const own = context.filePath
    ? normalize(context.filePath, ownFrame?.functionName ?? context.componentName ?? undefined)
    : "";
  if (own && !isLibraryPath(own)) {
    return {
      location: {
        file: own,
        line: context.lineNumber ?? undefined,
        column: context.columnNumber ?? undefined,
      },
      skippedLibrary: false,
    };
  }
  for (const frame of stack) {
    const file = frame.fileName ? normalize(frame.fileName, frame.functionName) : "";
    if (!file || isLibraryPath(file)) continue;
    return {
      location: { file, line: frame.lineNumber, column: frame.columnNumber },
      skippedLibrary: !!own,
    };
  }
  return null;
}

/** `Card.tsx:18`, for the toolbar. */
export function describeLocation({ file, line }: SourceLocation): string {
  const name = file.split(/[\\/]/).pop() || file;
  return line ? `${name}:${line}` : name;
}

/** The editor's URL scheme for an absolute path. */
export function editorUrl(editor: EditorId, path: string, line = 1, column = 1): string {
  // a Windows path still needs a leading slash after file/
  const slashed = path.startsWith("/") ? path : `/${path.replaceAll("\\", "/")}`;
  if (editor === "webstorm") {
    return `webstorm://open?file=${encodeURIComponent(path)}&line=${line}&column=${column}`;
  }
  return `${editor}://file${encodeURI(slashed)}:${line}:${column}`;
}

const isNext = (doc: Document) =>
  !!(
    doc.getElementById("__NEXT_DATA__") ||
    doc.querySelector("nextjs-portal") ||
    doc.querySelector('script[src*="/_next/"]')
  );

/** The app's basePath, read from where Next serves its scripts. */
const nextBasePath = (doc: Document) => {
  const src = doc.querySelector<HTMLScriptElement>('script[src*="/_next/"]')?.src;
  if (!src) return "";
  try {
    const { pathname } = new URL(src);
    return pathname.slice(0, pathname.indexOf("/_next/"));
  } catch {
    return "";
  }
};

/** Asks the dev server to open the file. True when it says it did. */
export async function openWithDevServer(
  location: SourceLocation,
  {
    doc = document,
    fetcher = fetch,
    root,
  }: { doc?: Document; fetcher?: typeof fetch; root?: string } = {},
): Promise<boolean> {
  const file = fromRoot(location.file, root);
  const line = location.line ?? 1;
  const column = location.column ?? 1;
  let url: string;
  if (isNext(doc)) {
    const params = new URLSearchParams({
      file,
      line1: String(line),
      column1: String(column),
    });
    url = `${nextBasePath(doc)}/__nextjs_launch-editor?${params}`;
  } else {
    // launch-editor reads the line and column from the file itself
    url = `/__open-in-editor?${new URLSearchParams({ file: `${file}:${line}:${column}` })}`;
  }
  try {
    const response = await fetcher(url);
    // a server without the route may answer with its HTML page instead of a 404
    const type = response.headers.get("content-type") ?? "";
    return response.ok && !type.includes("text/html");
  } catch {
    return false;
  }
}

function followLink(url: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.rel = "noopener";
  anchor.click();
}

export type OpenInEditorOptions = {
  /** The editor picked in Grab's menu. `auto` lets the dev server choose. */
  editor: EditorChoice;
  /** Absolute project root, for the URL scheme when there is no dev server route. */
  root?: string;
  doc?: Document;
  fetcher?: typeof fetch;
  open?: (url: string) => void;
};

export type OpenInEditorResult = "opened" | "no-root";

/**
 * Opens the file: through the dev server when the editor is `auto` or the
 * path can't be made absolute, else through the editor's URL scheme.
 */
export async function openSourceFile(
  location: SourceLocation,
  { editor, root, doc, fetcher, open = followLink }: OpenInEditorOptions,
): Promise<OpenInEditorResult> {
  const absolute = absolutePath(location.file, root);
  // A picked editor with a known path goes straight to it: the dev server
  // would open whichever editor it finds instead.
  if (editor !== "auto" && absolute) {
    open(editorUrl(editor, absolute, location.line, location.column));
    return "opened";
  }
  if (await openWithDevServer(location, { doc, fetcher, root })) return "opened";
  if (!absolute) return "no-root";
  open(editorUrl(editor === "auto" ? "vscode" : editor, absolute, location.line, location.column));
  return "opened";
}
