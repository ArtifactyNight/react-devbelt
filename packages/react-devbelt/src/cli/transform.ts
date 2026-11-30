// Source edits for `react-devbelt init`. Each takes a file's text and returns the
// new text, the same text when the change is already there, or `null` when the
// file doesn't look like we expect, so the CLI can print the manual step instead
// of guessing.

const IMPORT_RE = /^import\s[^;]*?["'][^"'\n]+["'][ \t]*;?[ \t]*$/gm;
const DIRECTIVE_RE = /^(?:\s*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*["']use (?:client|server)["'];?[ \t]*\n?/;

/**
 * Rewrites a double-quoted, semicolon-terminated `line` to the file's own import
 * style: single quotes and no semicolons when its existing imports use them.
 */
function matchStyle(source: string, line: string): string {
  const imports = [...source.matchAll(IMPORT_RE)].map((match) => match[0].trim());
  if (imports.length === 0) return line;
  const single = imports.filter((text) => /'[^']+'\s*;?$/.test(text)).length;
  const bare = imports.filter((text) => !text.endsWith(";")).length;
  let styled = line;
  if (single > imports.length / 2) styled = styled.replace(/"([^"]*)"/g, "'$1'");
  if (bare > imports.length / 2) styled = styled.replace(/;$/, "");
  return styled;
}

/** Adds `line` after the last import, or after a leading "use client" directive, or at the top. */
export function addImport(source: string, rawLine: string): string {
  const line = matchStyle(source, rawLine);
  if (source.includes(line)) return source;
  let end = -1;
  for (const match of source.matchAll(IMPORT_RE)) end = match.index + match[0].length;
  if (end >= 0) return `${source.slice(0, end)}\n${line}${source.slice(end)}`;
  const directive = source.match(DIRECTIVE_RE);
  if (directive) {
    const at = directive[0].length;
    return `${source.slice(0, at)}${line}\n${source.slice(at)}`;
  }
  return `${line}\n${source}`;
}

/** Makes `import "react-devbelt/install";` the very first import (after any directive). */
export function addInstallImport(source: string): string {
  if (source.includes('"react-devbelt/install"') || source.includes("'react-devbelt/install'")) {
    return source;
  }
  const line = matchStyle(source, 'import "react-devbelt/install";');
  const directive = source.match(DIRECTIVE_RE);
  const at = directive ? directive[0].length : 0;
  return `${source.slice(0, at)}${line}\n${source.slice(at)}`;
}

/** Wraps `export default <expr>` in next.config.{ts,mjs,js} with `withDevBelt(...)`. */
export function wrapNextConfig(source: string): string | null {
  if (/\bwithDevBelt\b/.test(source)) return source;
  const match = source.match(/^export default\s+/m);
  if (match?.index === undefined) return null;
  const start = match.index + match[0].length;
  const rest = source.slice(start);
  if (/^(?:async\s+)?(?:function|class)\b/.test(rest)) return null;
  const end = expressionEnd(rest);
  if (end === null) return null;
  const expression = rest.slice(0, end).trim();
  if (!expression) return null;
  const after = rest.slice(end).replace(/^[\s;]*/, "");
  const wrapped = `${source.slice(0, start)}withDevBelt(${expression});${after ? `\n${after}` : "\n"}`;
  return addImport(wrapped, 'import { withDevBelt } from "react-devbelt/next";');
}

/**
 * Where the expression that starts `text` ends: the first `;` or line break at
 * bracket depth 0 that isn't followed by a continuation. Strings, template
 * literals and comments are skipped. `null` when brackets don't balance.
 */
function expressionEnd(text: string): number | null {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"' || char === "'" || char === "`") {
      const close = skipString(text, i);
      if (close === null) return null;
      i = close;
    } else if (char === "/" && text[i + 1] === "/") {
      const newline = text.indexOf("\n", i);
      if (depth === 0) return i;
      i = newline === -1 ? text.length : newline - 1;
    } else if (char === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      if (close === -1) return null;
      i = close + 1;
    } else if (char === "(" || char === "[" || char === "{") {
      depth++;
    } else if (char === ")" || char === "]" || char === "}") {
      depth--;
      if (depth < 0) return null;
    } else if (depth === 0 && char === ";") {
      return i;
    } else if (depth === 0 && char === "\n") {
      // `withA(\n...)` already handled by depth; a chained `.foo()` or operator continues
      const next = text.slice(i + 1).match(/^\s*(\S)/)?.[1];
      if (next === undefined || !/[.?:+\-*/&|=,]/.test(next)) return i;
    }
  }
  return depth === 0 ? text.length : null;
}

function skipString(text: string, start: number): number | null {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === quote) return i;
  }
  return null;
}

/** What `init` renders: `<DevBelt />` itself, or a generated wrapper that carries a plugin list. */
export type Mount = { tag: string; importLine: string };

export const DEVBELT_MOUNT: Mount = {
  tag: "DevBelt",
  importLine: 'import { DevBelt } from "react-devbelt";',
};

/**
 * The file's text when a toolbar is already rendered there, else `undefined`.
 * A bare `<DevBelt />` from an earlier run is swapped for `mount` (`<DevBeltToolbar />`),
 * so rerunning init with plugins picked takes effect.
 */
function existingMount(source: string, mount: Mount): string | undefined {
  if (!/<DevBelt\w*\b/.test(source)) return undefined;
  if (mount.tag === "DevBelt" || new RegExp(`<${mount.tag}\\b`).test(source)) return source;
  if (!/<DevBelt\s*\/>/.test(source)) return source; // configured by hand: leave it
  const swapped = source
    .replace(/<DevBelt\s*\/>/, `<${mount.tag} />`)
    .replace(/^import \{ DevBelt \} from ["']react-devbelt["'];?[ \t]*\n/m, "");
  return addImport(swapped, mount.importLine);
}

/** Adds the import and renders the toolbar as the last child of `<body>`. */
export function addDevBeltToLayout(source: string, mount: Mount = DEVBELT_MOUNT): string | null {
  const existing = existingMount(source, mount);
  if (existing !== undefined) return existing;
  const element = `<${mount.tag} />`;
  const close = source.lastIndexOf("</body>");
  if (close === -1) return null;
  const lineStart = source.lastIndexOf("\n", close) + 1;
  const beforeClose = source.slice(lineStart, close);
  let next: string;
  if (beforeClose.trim() === "") {
    // `</body>` on its own line: match the indentation of the line above
    const prevEnd = lineStart - 1;
    const prevStart = source.lastIndexOf("\n", prevEnd - 1) + 1;
    const prevIndent = source.slice(prevStart, prevEnd).match(/^\s*/)?.[0] ?? "";
    const indent = prevIndent.length > beforeClose.length ? prevIndent : `${beforeClose}  `;
    next = `${source.slice(0, lineStart)}${indent}${element}\n${source.slice(lineStart)}`;
  } else {
    next = `${source.slice(0, close)}${element}${source.slice(close)}`;
  }
  return addImport(next, mount.importLine);
}

/**
 * Renders `<DevBelt />` right after the self-closing `<tag ... />` element
 * (`<App />` in a Vite entry, `<Component {...pageProps} />` in pages/_app).
 * Wraps the two in a fragment when the element has no JSX parent.
 */
export function addDevBeltBeside(
  source: string,
  tag: string,
  mount: Mount = DEVBELT_MOUNT,
): string | null {
  const existing = existingMount(source, mount);
  if (existing !== undefined) return existing;
  const toolbar = `<${mount.tag} />`;
  let next: string;
  const ownLine = source.match(new RegExp(`^([ \\t]*)<${tag}\\b[^>\\n]*\\/>[ \\t]*$`, "m"));
  const inline = source.match(new RegExp(`(?:render\\(|return\\s+\\(?)\\s*(<${tag}\\b[^>\\n]*\\/>)`));
  if (ownLine?.index !== undefined) {
    const indent = ownLine[1]!;
    const element = ownLine[0].trim();
    const start = ownLine.index;
    const end = start + ownLine[0].length;
    const before = source.slice(0, start).trimEnd();
    const hasJsxParent = before.endsWith(">");
    const replacement = hasJsxParent
      ? `${ownLine[0]}\n${indent}${toolbar}`
      : `${indent}<>\n${indent}  ${element}\n${indent}  ${toolbar}\n${indent}</>`;
    next = source.slice(0, start) + replacement + source.slice(end);
  } else if (inline?.index !== undefined) {
    const element = inline[1]!;
    const at = inline.index + inline[0].length - element.length;
    next = `${source.slice(0, at)}<>${element}${toolbar}</>${source.slice(at + element.length)}`;
  } else {
    return null;
  }
  return addImport(next, mount.importLine);
}

/**
 * Vite / CRA entry: makes `react-devbelt/install` the first import and renders
 * `<DevBelt />` next to `<App />`.
 */
export function addDevBeltToEntry(source: string, mount: Mount = DEVBELT_MOUNT): string | null {
  const next = addDevBeltBeside(source, "App", mount);
  return next === null ? null : addInstallImport(next);
}
