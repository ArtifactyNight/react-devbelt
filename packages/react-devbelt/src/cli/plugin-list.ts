// Finds and edits the Plugin list: the array literal that starts with `...defaultPlugins()`.
// Text in, text out. `null` means "can't edit this safely", so the CLI prints a manual step.

import { addImport } from "./transform";

type Span = { start: number; end: number };

export type PluginList = {
  /** index of `[` */
  start: number;
  /** index of the matching `]` */
  end: number;
  entries: (Span & { text: string })[];
};

const LIST_RE = /\[\s*\.\.\.defaultPlugins\s*\(/g;

/**
 * The file's one Plugin list. `undefined` when there is none, `null` when there
 * are several or the one there can't be split into entries.
 */
export function findPluginList(source: string): PluginList | null | undefined {
  const matches = [...source.matchAll(LIST_RE)];
  if (matches.length === 0) return undefined;
  if (matches.length > 1) return null;
  const start = matches[0]!.index;
  return splitArray(source, start);
}

/** Splits the array literal whose `[` is at `start` into its top-level entries. */
function splitArray(source: string, start: number): PluginList | null {
  const entries: PluginList["entries"] = [];
  let depth = 0;
  let entryStart = start + 1;
  let last = "[";
  const push = (end: number) => {
    const raw = source.slice(entryStart, end);
    const text = raw.trim();
    if (text) {
      const offset = entryStart + raw.indexOf(text);
      entries.push({ start: offset, end: offset + text.length, text });
    }
  };
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i]!;
    if (char === '"' || char === "'" || char === "`") {
      const close = skipQuoted(source, i);
      if (close === null) return null;
      i = close;
    } else if (char === "/" && source[i + 1] === "/") {
      const newline = source.indexOf("\n", i);
      if (newline === -1) return null;
      i = newline - 1;
      continue;
    } else if (char === "/" && source[i + 1] === "*") {
      const close = source.indexOf("*/", i + 2);
      if (close === -1) return null;
      i = close + 1;
      continue;
    } else if (char === "/" && /[(,=:[!&|?{};]/.test(last)) {
      const close = skipRegex(source, i);
      if (close === null) return null;
      i = close;
    } else if (char === "(" || char === "[" || char === "{") {
      depth++;
    } else if (char === ")" || char === "}" || (char === "]" && depth > 0)) {
      depth--;
      if (depth < 0) return null;
    } else if (char === "]") {
      push(i);
      return { start, end: i, entries };
    } else if (char === "," && depth === 0) {
      push(i);
      entryStart = i + 1;
    }
    if (!/\s/.test(char)) last = char;
  }
  return null;
}

function skipQuoted(text: string, start: number): number | null {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === quote) return i;
    else if (quote !== "`" && text[i] === "\n") return null;
  }
  return null;
}

function skipRegex(text: string, start: number): number | null {
  let inClass = false;
  for (let i = start + 1; i < text.length; i++) {
    const char = text[i];
    if (char === "\\") i++;
    else if (char === "\n") return null;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) {
      while (/[a-z]/.test(text[i + 1] ?? "")) i++;
      return i;
    }
  }
  return null;
}

/** The factory an entry calls: `storage` for `storage({ ... })`. */
function entryFactory(text: string): string | undefined {
  return text.match(/^([A-Za-z_$][\w$]*)\s*\(/)?.[1];
}

/** Factories the Plugin list calls, in order. */
export function listedFactories(list: PluginList): string[] {
  return list.entries.map((entry) => entryFactory(entry.text)).filter((name) => name !== undefined);
}

/** Appends `call` to the Plugin list, on its own line when the list is one entry per line. */
export function addToPluginList(source: string, call: string): string | null {
  const list = findPluginList(source);
  if (!list) return null;
  const factory = entryFactory(call);
  if (factory && listedFactories(list).includes(factory)) return source;
  const last = list.entries.at(-1);
  if (!last) return null;
  const lineStart = source.lastIndexOf("\n", last.start) + 1;
  const multiline = lineStart > list.start;
  const separator = multiline ? `,\n${source.slice(lineStart, last.start)}` : ", ";
  return `${source.slice(0, last.end)}${separator}${call}${source.slice(last.end)}`;
}

/** Removes every entry that calls `factory`. The leading `...defaultPlugins()` always stays. */
export function removeFromPluginList(source: string, factory: string): string | null {
  const list = findPluginList(source);
  if (!list) return null;
  let next = source;
  for (let i = list.entries.length - 1; i >= 1; i--) {
    const entry = list.entries[i]!;
    if (entryFactory(entry.text) !== factory) continue;
    const previous = list.entries[i - 1]!;
    next = `${next.slice(0, previous.end)}${next.slice(entry.end)}`;
  }
  return next;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function namedImportRe(module: string): RegExp {
  return new RegExp(`^import\\s*\\{([^}]*)\\}\\s*from\\s*["']${escape(module)}["'][ \\t]*;?[ \\t]*\\n?`, "m");
}

/** Adds `name` to `import { ... } from "module"`, sorted, or adds the import line. */
export function addNamedImport(source: string, name: string, module: string): string {
  const match = source.match(namedImportRe(module));
  if (match?.index === undefined) return addImport(source, `import { ${name} } from "${module}";`);
  const names = match[1]!.split(",").map((part) => part.trim()).filter(Boolean);
  if (names.includes(name)) return source;
  const sorted = [...names, name].sort();
  const multiline = match[1]!.includes("\n");
  const indent = match[1]!.match(/\n([ \t]*)\S/)?.[1] ?? "  ";
  const body = multiline ? `{\n${sorted.map((entry) => `${indent}${entry},\n`).join("")}}` : `{ ${sorted.join(", ")} }`;
  const replaced = match[0].replace(/\{[^}]*\}/, body);
  return `${source.slice(0, match.index)}${replaced}${source.slice(match.index + match[0].length)}`;
}

/** Drops `name` from `import { ... } from "module"`, and the whole line when nothing is left. */
export function removeNamedImport(source: string, name: string, module: string): string {
  const match = source.match(namedImportRe(module));
  if (match?.index === undefined) return source;
  const names = match[1]!.split(",").map((part) => part.trim()).filter(Boolean);
  if (!names.includes(name)) return source;
  const rest = names.filter((entry) => entry !== name);
  let replaced = "";
  if (rest.length > 0) {
    const multiline = match[1]!.includes("\n");
    const indent = match[1]!.match(/\n([ \t]*)\S/)?.[1] ?? "  ";
    const body = multiline ? `{\n${rest.map((entry) => `${indent}${entry},\n`).join("")}}` : `{ ${rest.join(", ")} }`;
    replaced = match[0].replace(/\{[^}]*\}/, body);
  }
  return `${source.slice(0, match.index)}${replaced}${source.slice(match.index + match[0].length)}`;
}

/** Whether `name` appears in `source` outside import lines. */
export function usesIdentifier(source: string, name: string): boolean {
  const body = source.replace(/^import\s[^;]*?from\s*["'][^"'\n]+["'][ \t]*;?/gm, "");
  return new RegExp(`(?<![\\w$.])${escape(name)}(?![\\w$])`).test(body);
}

/** Drops every `import { name } from "..."` line that brings in only `name`, from any module. */
export function removeLoneImport(source: string, name: string): string {
  return source.replace(new RegExp(`^import\\s*\\{\\s*${escape(name)}\\s*\\}\\s*from\\s*["'][^"'\\n]+["'][ \\t]*;?[ \\t]*\\n`, "m"), "");
}
