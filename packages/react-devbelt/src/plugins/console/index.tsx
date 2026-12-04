"use client";

import { SquareTerminalIcon } from "lucide-react";
import * as React from "react";

import { clampLimit, text } from "../../core/agent-tools";
import {
  filterConsoleEntries,
  formatConsoleForAgent,
  getConsoleEntries,
  installConsoleLog,
} from "./log";
import { definePlugin } from "../../plugin-api";
import { MorphText } from "../../ui/primitives/morph-text";
import { ConsolePanel, useConsoleSummary } from "./panel";

// only React's development build has captureOwnerStack
const ownerStack = () =>
  (React as { captureOwnerStack?: () => string | null }).captureOwnerStack?.() ??
  null;

function ConsoleBadge() {
  const { total, errors } = useConsoleSummary();
  return total > 0 ? (
    <span
      className={`min-w-[3ch] text-[10px] tabular-nums ${errors > 0 ? "text-danger-fg" : "text-warning-fg"}`}
    >
      <MorphText>{total}</MorphText>
    </span>
  ) : null;
}

function ConsoleHint() {
  const { errors, warnings } = useConsoleSummary();
  return errors + warnings > 0 ? (
    <>
      {` · ${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}`}
    </>
  ) : null;
}

/** console.error, console.warn, uncaught errors and unhandled rejections, with stacks. */
export function consolePlugin() {
  return definePlugin({
    id: "console",
    name: "Console",
    label: "Console errors and warnings",
    icon: <SquareTerminalIcon className="size-4" aria-hidden="true" />,
    install() {
      installConsoleLog({ ownerStack });
    },
    Badge: ConsoleBadge,
    Hint: ConsoleHint,
    window: {
      title: "Console",
      size: { width: 700, height: 400, minWidth: 420, minHeight: 220 },
      Component: ConsolePanel,
    },
    agentTools: [
      {
        name: "devbelt_get_console",
        description:
          "List console errors and warnings logged by the page (newest first) as Markdown, with stacks and ids. To check a fix, pass `since` with the time you made it.",
        inputSchema: {
          type: "object",
          properties: {
            level: { type: "string", enum: ["error", "warn"] },
            id: { type: "number", description: "Only the entry with this id" },
            search: {
              type: "string",
              description: "Only entries whose message or stack contains this",
            },
            since: {
              type: "string",
              description: "Only entries logged after this ISO 8601 time",
            },
            limit: {
              type: "number",
              description: "How many to return, default 10, max 100",
            },
          },
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        run: (input) => {
          const entries = filterConsoleEntries(getConsoleEntries(), input).slice(
            0,
            clampLimit(input.limit, 10),
          );
          return text(
            entries.length === 0
              ? getConsoleEntries().length === 0
                ? "Nothing logged."
                : "Nothing matches."
              : formatConsoleForAgent(entries),
          );
        },
      },
    ],
  });
}
