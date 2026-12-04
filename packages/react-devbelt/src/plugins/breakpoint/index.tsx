"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { RulerIcon, SquareDashedIcon } from "lucide-react";

import { text } from "../../core/agent-tools";
import {
  BASE_BREAKPOINT,
  DEFAULT_BREAKPOINTS,
  parseBreakpointWidth,
  resolveBreakpoint,
  validateBreakpoints,
  type Breakpoints,
} from "./breakpoints";
import { readString, writeString } from "../../core/storage";
import { definePlugin } from "../../plugin-api";
import { MorphText } from "../../ui/primitives/morph-text";
import { toolbarItemClass } from "../../ui/primitives/styles";
import {
  getFrameDocument,
  getViewportState,
  presetOf,
  useViewportState,
} from "../viewport/store";
import { useVerticalDock } from "../../ui/toolbar/dock-edge";

// The outline is a stylesheet, not per-element edits, so removing it leaves
// the page exactly as it was. Anything inside the toolbar's host, its container
// or a Window is excluded (shadow DOM already hides the toolbar's own markup).
const OUTLINE_ATTR = "data-devbelt-outline";
const SKIPPED = ["devbelt-root", "[data-devbelt]", "[data-devbelt-window]"];
const OUTLINE_CSS = `*${SKIPPED.map((s) => `:not(${s}):not(${s} *)`).join("")}{outline:1px solid rgba(239,68,68,.6)!important;outline-offset:-1px!important}`;

/** The toggle's state, one per plugin instance. */
const OUTLINE_STORAGE_KEY = "breakpoint-outline";

function createOutlineStore(initial: boolean) {
  const stored = readString(OUTLINE_STORAGE_KEY);
  let on = stored === null ? initial : stored === "1";
  const listeners = new Set<() => void>();
  return {
    get: () => on,
    set(next: boolean) {
      on = next;
      writeString(OUTLINE_STORAGE_KEY, next ? "1" : "0");
      listeners.forEach((l) => l());
    },
    use: () =>
      useSyncExternalStore(
        (l) => {
          listeners.add(l);
          return () => {
            listeners.delete(l);
          };
        },
        () => on,
        () => false,
      ),
  };
}

/** Adds the outline stylesheet to a document; returns the remover. */
function applyOutline(doc: Document): () => void {
  const style = doc.createElement("style");
  style.setAttribute(OUTLINE_ATTR, "");
  style.textContent = OUTLINE_CSS;
  (doc.head ?? doc.documentElement).append(style);
  return () => style.remove();
}

export type BreakpointOptions = {
  /**
   * Breakpoint name to minimum width (px number, or a `rem`/`px` string).
   * Default: Tailwind v4's `sm 40rem`, `md 48rem`, `lg 64rem`, `xl 80rem`, `2xl 96rem`.
   */
  breakpoints?: Breakpoints;
  /** Name of the range below the smallest breakpoint. Default `base`. */
  base?: string;
  /** Start with the outline on. Default off. A saved choice wins after the first toggle. */
  outline?: boolean;
};

/** The Frame's width when the viewport Plugin has one, else the window's. */
function currentWidth(): number {
  return presetOf(getViewportState())?.width ?? window.innerWidth;
}

function useWidth(): number {
  const state = useViewportState();
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const update = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return presetOf(state)?.width ?? windowWidth;
}

/** The current breakpoint and width, e.g. `md · 812px`. */
export function breakpoint(options: BreakpointOptions = {}) {
  const breakpoints = options.breakpoints ?? DEFAULT_BREAKPOINTS;
  const base = options.base ?? BASE_BREAKPOINT;
  validateBreakpoints(breakpoints, base);
  const describe = (width: number) =>
    `${resolveBreakpoint(width, breakpoints, base)} · ${Math.round(width)}px`;

  const outline = createOutlineStore(options.outline ?? false);

  // The readout and the toggle share one Item, so pinning shows both and
  // unpinning removes both. The outline effect lives here too: unmounting
  // the Item (unpin) takes the stylesheet with it.
  function BreakpointItem() {
    const on = outline.use();
    const width = useWidth();
    const vertical = useVerticalDock();
    const { active, src, frameVersion } = useViewportState();
    useEffect(() => {
      if (!on) return;
      const offs = [document, getFrameDocument()]
        .filter((doc): doc is Document => Boolean(doc))
        .map(applyOutline);
      return () => offs.forEach((off) => off());
    }, [on, active, src, frameVersion]);
    return (
      <>
        <span className={`text-fg tabular-nums ${vertical ? "text-[11px]" : "px-2"}`}>
          <MorphText>
            {vertical ? resolveBreakpoint(width, breakpoints, base) : describe(width)}
          </MorphText>
        </span>
        <button
          type="button"
          aria-label="Outline all elements"
          title="Outline all elements"
          aria-pressed={on}
          onClick={() => outline.set(!on)}
          className={`${toolbarItemClass} px-3 ${on ? "bg-inverse text-fg-inverse hover:bg-inverse [&_svg]:text-fg-inverse" : ""}`}
        >
          <SquareDashedIcon className="size-4" aria-hidden="true" />
        </button>
      </>
    );
  }

  function BreakpointChip() {
    return (
      <span className="tabular-nums">
        <MorphText>{describe(useWidth())}</MorphText>
      </span>
    );
  }

  return definePlugin({
    id: "breakpoint",
    name: "Breakpoint",
    pinned: false,
    icon: <RulerIcon className="size-4" aria-hidden="true" />,
    Item: BreakpointItem,
    ChipStatus: BreakpointChip,
    agentTools: [
      {
        name: "devbelt_get_breakpoint",
        description:
          "The page's current responsive breakpoint and width, the declared breakpoints with their minimum widths, and whether the element outline is on. Read-only.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        run: () => {
          const width = currentWidth();
          const declared = Object.entries(breakpoints)
            .map(([name, value]) => [name, parseBreakpointWidth(value) ?? 0] as const)
            .sort((a, b) => a[1] - b[1]);
          return text(
            [
              `Breakpoint: ${resolveBreakpoint(width, breakpoints, base)}`,
              `Width: ${Math.round(width)}px${presetOf(getViewportState()) ? " (the device Frame's width)" : ""}`,
              `Declared breakpoints (minimum width): ${[`${base} 0px`, ...declared.map(([n, px]) => `${n} ${px}px`)].join(", ")}`,
              `Outline: ${outline.get() ? "on" : "off"}`,
            ].join("\n"),
          );
        },
      },
    ],
    debugContext: () => [
      {
        label: "Breakpoint",
        value: `${describe(currentWidth())}${presetOf(getViewportState()) ? " (Frame width)" : ""}`,
      },
    ],
  });
}
