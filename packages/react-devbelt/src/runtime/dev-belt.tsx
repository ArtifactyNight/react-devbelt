"use client";

import { useSyncExternalStore } from "react";

import type { AiTool } from "../plugins/ai-handoff/ai-tools";
import type { DevBeltPlugin } from "../plugin-api";
import type { Isolation } from "../ui/toolbar/toolbar-root";
import type { PanelMode } from "../ui/toolbar/use-dev-layout";

export type DevBeltProps = {
  /**
   * What the toolbar offers. Default: Viewport, Grab, Open in editor,
   * Network, Console, Display and Copy debug bundle. Create the array once, at module level.
   */
  plugins?: readonly DevBeltPlugin[];
  /**
   * `"shadow"` (default) renders in a shadow root with its own stylesheet, so
   * nothing leaks in or out. `"none"` renders in a plain div and expects you
   * to import `react-devbelt/styles.css`.
   */
  isolation?: Isolation;
  /**
   * How tools open: `"window"` (default) is a floating, draggable, resizable
   * window; `"popover"` is a panel on the tool's toolbar item, one at a time.
   * People can change it in More tools, and their choice is remembered.
   */
  panelMode?: PanelMode;
  /**
   * The AI tools offered for "open in …" (Console, Copy debug bundle). Default:
   * Cursor, Claude Code and Codex. Add your own with `{ id, label, link }`;
   * create the array once, at module level.
   */
  aiTools?: readonly AiTool[];
  /** Turn the toolbar off without removing it, e.g. `enabled={!isDemo}`. Default true. */
  enabled?: boolean;
};

// Fetched as soon as the app imports this module, not at the first render. Not `React.lazy`:
// once its fallback has shown, Suspense holds the content back for about 300ms.
function preload<Module extends { default: unknown }>(load: () => Promise<Module>) {
  let loaded: Module["default"] | null = null;
  const listeners = new Set<() => void>();
  if (typeof window !== "undefined") {
    load().then(
      (module) => {
        loaded = module.default;
        for (const listener of listeners) listener();
      },
      (error) => console.error("devbelt: the toolbar failed to load", error),
    );
  }
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => loaded,
  };
}

// Decided at build time, so a production build drops the import() and never
// emits the toolbar chunk (ui-sdk panels, highlight.js, react-grab) at all.
const toolbar =
  process.env.NODE_ENV !== "production"
    ? preload(() => import("../ui/toolbar/toolbar-entry"))
    : null;

const noopSubscribe = () => () => {};
const nothing = () => null;

/**
 * The dev toolbar. Renders nothing in production builds and on the server.
 * Put it once in your root layout.
 */
export function DevBelt({
  plugins,
  isolation = "shadow",
  panelMode,
  aiTools,
  enabled = true,
}: DevBeltProps) {
  // null on the server and while hydrating, and until the toolbar has arrived
  const ToolbarImpl = useSyncExternalStore(
    toolbar?.subscribe ?? noopSubscribe,
    toolbar?.get ?? nothing,
    nothing,
  );
  if (!ToolbarImpl || !enabled) return null;
  return (
    <ToolbarImpl plugins={plugins} isolation={isolation} panelMode={panelMode} aiTools={aiTools} />
  );
}
