// @vitest-environment jsdom

import { beforeAll, beforeEach, expect, test, vi } from "vitest";

import {
  clearConsoleLog,
  filterConsoleEntries,
  formatConsoleArgs,
  formatConsoleForAgent,
  getConsoleEntries,
  installConsoleLog,
} from "./log";

const passthrough = vi.fn();

beforeAll(() => {
  console.error = passthrough;
  console.warn = passthrough;
  installConsoleLog();
});

beforeEach(() => {
  clearConsoleLog();
  passthrough.mockClear();
});

test("records console.error and console.warn and still prints them", () => {
  console.error("Boom");
  console.warn("Careful");

  const [warn, error] = getConsoleEntries();
  expect(error).toMatchObject({ level: "error", message: "Boom", count: 1 });
  expect(warn).toMatchObject({ level: "warn", message: "Careful" });
  expect(passthrough).toHaveBeenCalledTimes(2);
  expect(error.pageUrl).toMatch(/^http/);
  expect(error.viewport).toMatch(/^Full \d+×\d+$/);
});

test("fills printf-style placeholders like the browser console", () => {
  expect(
    formatConsoleArgs(["Got %s of %d (%o)", "a", 3.7, { x: 1 }, "extra"]),
  ).toBe('Got a of 3 ({"x":1}) extra');
  expect(formatConsoleArgs(["100%% sure", "left"])).toBe("100% sure left");
  expect(formatConsoleArgs(["no placeholders", 1, { a: 1 }])).toBe(
    'no placeholders 1 {"a":1}',
  );
});

test("an Error argument brings its stack along", () => {
  const error = new Error("exploded");
  console.error(error);
  const [entry] = getConsoleEntries();
  expect(entry.message).toContain("exploded");
  expect(entry.stack).toContain("exploded");
});

test("identical messages in a row collapse into a count", () => {
  console.error("same");
  console.error("same");
  console.error("same");
  console.error("different");
  console.error("same");
  expect(getConsoleEntries().map((e) => [e.message, e.count])).toEqual([
    ["same", 1],
    ["different", 1],
    ["same", 3],
  ]);
});

test("uncaught errors and unhandled rejections are recorded", () => {
  window.dispatchEvent(
    new ErrorEvent("error", {
      message: "kaput",
      filename: "app.js",
      lineno: 3,
      colno: 9,
      error: new Error("kaput"),
    }),
  );
  const rejection = new Event("unhandledrejection") as PromiseRejectionEvent;
  Object.defineProperty(rejection, "reason", { value: new Error("nope") });
  window.dispatchEvent(rejection);

  const [rejected, uncaught] = getConsoleEntries();
  expect(uncaught.message).toBe("Uncaught kaput (app.js:3:9)");
  expect(rejected.message).toContain("Unhandled promise rejection:");
  expect(rejected.message).toContain("nope");
});

test("formats entries as markdown with a safe fence", () => {
  console.error("has ``` fence");
  const text = formatConsoleForAgent(getConsoleEntries());
  expect(text).toMatch(/^## console\.error\n/);
  expect(text).toContain("- **Page:** http");
  expect(text).toContain("- **Viewport:** Full");
  expect(text).toContain("### Message\n````text\nhas ``` fence\n````");
});

test("a repeated message shows its count in the heading", () => {
  console.warn("again");
  console.warn("again");
  expect(formatConsoleForAgent(getConsoleEntries())).toMatch(
    /^## console\.warn \(×2\)/,
  );
});

test("secrets are Redacted before they reach the log", () => {
  console.error("GET /me?access_token=abc123 failed", { password: "hunter2" });
  const [entry] = getConsoleEntries();
  expect(entry.message).not.toContain("abc123");
  expect(entry.message).not.toContain("hunter2");
});

test("keeps the React owner stack when one is available", () => {
  installConsoleLog({ ownerStack: () => "\n    at Cart" });
  console.error("inside Cart");
  installConsoleLog({ ownerStack: () => null });
  console.error("outside React");

  const [outside, inside] = getConsoleEntries();
  expect(inside.ownerStack).toBe("    at Cart");
  expect(formatConsoleForAgent([inside])).toContain("### React owner stack");
  expect(outside.ownerStack).toBeNull();
});

test("filters by id, level, text and time", () => {
  console.error("Payment failed");
  console.warn("Slow image");
  const entries = getConsoleEntries();
  const [warn, error] = entries;
  expect(filterConsoleEntries(entries, { search: "PAYMENT" })).toEqual([error]);
  expect(filterConsoleEntries(entries, { id: warn.id })).toEqual([warn]);
  expect(filterConsoleEntries(entries, { level: "error" })).toEqual([error]);
  expect(
    filterConsoleEntries(entries, {
      since: new Date(warn.at + 1).toISOString(),
    }),
  ).toEqual([]);
  expect(filterConsoleEntries(entries, { since: "not a date" })).toHaveLength(2);
});
