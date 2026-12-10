"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ariaKeyshortcuts } from "@ui-sdk/core/shortcuts";
import { Button } from "@ui-sdk/react/button";
import { ToolbarSeparator } from "@ui-sdk/react/toolbar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { ChevronDownIcon } from "lucide-react";

import { defaultAiTools, type AiTool } from "../../plugins/ai-handoff/ai-tools";
import { exposedAgentTools, registerAgentTools } from "../../core/agent-tools";
import type { DebugEntry } from "../../core/debug-bundle";
import { readString, writeString } from "../../core/storage";
import { installPlugins } from "../../runtime/install-plugins";
import type { DevBeltPlugin, ToolbarApi } from "../../plugin-api";
import { ToolbarContext } from "./context";
import { DockEdgeContext, isVerticalEdge } from "./dock-edge";
import { DefaultItem } from "./default-item";
import { FloatingWindow } from "../window/floating-window";
import { ItemMenu } from "./item-menu";
import { ToolbarStrip } from "./toolbar-strip";
import { MoreButton } from "./more-button";
import { SettingsDialog } from "../settings/settings-dialog";
import { PluginBoundary } from "./plugin-boundary";
import { PluginPopover } from "../window/plugin-popover";
import { spring } from "../vendor/fluid-functionalism/springs";
import {
  COLLAPSE_EVENT,
  COLLAPSE_SHORTCUT,
  collapseLabel,
  forwardToTop,
  HIDE_EVENT,
  hideLabel,
  installToolbarShortcuts,
} from "./toolbar-shortcuts";
import { easeOutClass, foldDurationClass } from "../primitives/motion";
import { kbdClass, tooltipClass } from "../primitives/styles";
import { ToolbarPortal, useMount, type Isolation } from "./toolbar-root";
import {
  clampRect,
  defaultRect,
  useDevLayout,
  type PanelMode,
} from "./use-dev-layout";
import { useDockPosition } from "../window/use-dock-position";

const COLLAPSE_KEY = "collapsed";
// lucide's chevron points down; expanded it points at the docked edge
const CHEVRON = { bottom: 0, left: 90, top: 180, right: 270 } as const;
// Items draw themselves for a row; upright, every button becomes a 32px square column
const UPRIGHT =
  "[&_button]:h-auto [&_button]:min-h-8 [&_button]:w-8 [&_button]:flex-col [&_button]:justify-center [&_button]:gap-0.5 [&_button]:px-0 [&_button]:py-1";
// An open ui-sdk popup (menu, popover, dialog) owns Esc until it has closed.
const OPEN_POPUP =
  '[data-slot$="-content"][data-open]:not([data-slot="tooltip-content"])';

export type ToolbarProps = {
  plugins: readonly DevBeltPlugin[];
  isolation: Isolation;
  /** How tools open until the person picks a mode in More tools. Default `"window"`. */
  panelMode?: PanelMode;
  /** The AI tools offered for "open in …". Default: Cursor, Claude Code and Codex. */
  aiTools?: readonly AiTool[];
};

/**
 * Installs the plugins in this frame. Inside the viewport iframe that is all
 * it does: the toolbar itself lives in the top window.
 */
export default function ToolbarImpl({
  plugins,
  isolation,
  panelMode,
  aiTools,
}: ToolbarProps) {
  const [embedded] = useState(() => window.self !== window.top);
  // identity of the list, so an inline `plugins={[...]}` doesn't reinstall
  const key = plugins.map((p) => p.id).join("|");

  useEffect(() => installPlugins(plugins), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // inside the viewport frame the shortcuts still work: the top window owns the toolbar
  useEffect(
    () =>
      embedded
        ? installToolbarShortcuts({
            collapse: () => forwardToTop(COLLAPSE_EVENT),
            hide: () => forwardToTop(HIDE_EVENT),
          })
        : undefined,
    [embedded],
  );

  return embedded ? null : (
    <TopToolbar
      plugins={plugins}
      isolation={isolation}
      panelMode={panelMode}
      aiTools={aiTools}
    />
  );
}

function TopToolbar({ plugins, isolation, panelMode, aiTools }: ToolbarProps) {
  const pluginCss = useMemo(
    () => plugins.flatMap((p) => (p.styles ? [p.styles] : [])),
    [plugins],
  );
  const mount = useMount(isolation, pluginCss);

  const [collapsed, setCollapsed] = useState(
    () => readString(COLLAPSE_KEY) === "1",
  );
  // Hidden is for the session only: a reload brings the toolbar back, so it is never lost.
  const [hidden, setHidden] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const dock = useDockPosition();
  const layout = useDevLayout(plugins, panelMode);

  // Latest state for the stable API object and the Esc listener below.
  const live = useRef({ layout, plugins, aiTools, hidden });
  // the last plugin shown as a popover, kept so its popover can play its close
  const [lastPopover, setLastPopover] = useState<DevBeltPlugin | undefined>(undefined);
  const escapeHolds = useRef(0);
  useEffect(() => {
    live.current = { layout, plugins, aiTools, hidden };
  });

  const api = useMemo<ToolbarApi | null>(
    () =>
      mount
        ? {
            container: mount.container,
            root: mount.root,
            openWindow: (id) => live.current.layout.open(id),
            closeWindow: (id) => live.current.layout.close(id),
            toggleWindow: (id) => live.current.layout.toggle(id),
            get aiTools() {
              return live.current.aiTools ?? defaultAiTools;
            },
            debugContext: () => collectDebugContext(live.current.plugins),
            debugSections: () =>
              live.current.plugins.flatMap((p) => {
                try {
                  return p.debugSections?.() ?? [];
                } catch {
                  return [];
                }
              }),
            closeSettings: () => setSettingsOpen(false),
            setHidden: (next) => {
              if (next) setSettingsOpen(false);
              setHidden(next);
            },
            isHidden: () => live.current.hidden,
            holdEscape: () => {
              escapeHolds.current++;
              let released = false;
              return () => {
                if (!released) {
                  released = true;
                  escapeHolds.current--;
                }
              };
            },
          }
        : null,
    [mount],
  );

  // Tools for the browser's agent, from every plugin.
  const toolKey = plugins.map((p) => `${p.id}:${p.agent?.write === true}`).join("|");
  const apiRef = useRef(api);
  useEffect(() => {
    apiRef.current = api;
  });
  useEffect(
    () =>
      registerAgentTools(
        exposedAgentTools(plugins),
        () => apiRef.current as ToolbarApi,
      ),
    [toolKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Esc closes the window in front, wherever focus is, one per press. It
  // leaves the key alone while something else should have it: an overlay that
  // holds Esc (Grab) or an open menu, popover or dialog (closes first).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const { layout: current } = live.current;
      if (live.current.hidden || escapeHolds.current > 0 || current.layout.open.length === 0) {
        return;
      }
      const root = mount?.root ?? document;
      if (root.querySelector(OPEN_POPUP) || document.querySelector(OPEN_POPUP)) {
        return;
      }
      event.preventDefault();
      current.close(current.layout.open[current.layout.open.length - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mount]);

  const toggleCollapsed = () =>
    setCollapsed((current) => {
      writeString(COLLAPSE_KEY, current ? "0" : "1");
      return !current;
    });
  const toggleHidden = () => {
    setSettingsOpen(false);
    setHidden((current) => !current);
  };

  // ⌘. collapses to the chip (or brings back a hidden toolbar); ⌘/ hides everything.
  // They also arrive as events from the viewport frame.
  const shortcutActions = useRef({ collapse: () => {}, hide: () => {} });
  useEffect(() => {
    shortcutActions.current = {
      collapse: () => (live.current.hidden ? setHidden(false) : toggleCollapsed()),
      hide: toggleHidden,
    };
  });
  useEffect(() => {
    const collapse = () => shortcutActions.current.collapse();
    const hide = () => shortcutActions.current.hide();
    const off = installToolbarShortcuts({ collapse, hide });
    window.addEventListener(COLLAPSE_EVENT, collapse);
    window.addEventListener(HIDE_EVENT, hide);
    return () => {
      off();
      window.removeEventListener(COLLAPSE_EVENT, collapse);
      window.removeEventListener(HIDE_EVENT, hide);
    };
  }, []);

  const { edge } = dock;
  const vertical = isVerticalEdge(edge);
  const popupSide = ({ top: "bottom", bottom: "top", left: "right", right: "left" } as const)[edge];
  const separator = `bg-pressed ${vertical ? "h-px w-4 shrink-0" : "h-4 w-px max-sm:mx-0.5"}`;

  const run = (plugin: DevBeltPlugin) => {
    if (!api) return;
    if (plugin.window) layout.open(plugin.id);
    else void plugin.run?.(api);
  };

  if (!api) return null;

  const pinned = plugins.filter((p) => layout.isPinned(p));
  const byId = new Map(plugins.map((p) => [p.id, p]));
  // a popover points at the toolbar, so it waits while the toolbar is tucked away
  const popoverId =
    layout.mode === "popover" && !collapsed ? layout.layout.open.at(-1) : undefined;
  const popover = popoverId ? byId.get(popoverId) : undefined;
  // the popover that just closed stays rendered, closed, so it can play its exit
  if (popover && popover !== lastPopover) setLastPopover(popover);
  const shownPopover = popover ?? lastPopover;

  return (
    <ToolbarContext.Provider value={api}>
      {/* the OS reduced-motion setting drops transforms and layout moves; fades stay */}
      <MotionConfig reducedMotion="user">
      <ToolbarPortal mount={mount}>
        {plugins.map((plugin) =>
          plugin.Overlay ? (
            <PluginBoundary key={plugin.id} plugin={plugin.id}>
              <plugin.Overlay />
            </PluginBoundary>
          ) : null,
        )}

        <div style={{ display: hidden ? "none" : "contents" }}>
        <DockEdgeContext.Provider value={edge}>
        <SettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          plugins={plugins}
          isPinned={layout.isPinned}
          mode={layout.mode}
          onMode={layout.setMode}
          onCollapse={toggleCollapsed}
          onHide={toggleHidden}
          onRun={run}
          onPin={layout.setPinned}
          onReset={() => {
            layout.reset();
            dock.reset();
          }}
        />

        {shownPopover?.window ? (
          <PluginPopover
            key={shownPopover.id}
            id={shownPopover.id}
            title={shownPopover.window.title ?? shownPopover.name}
            icon={shownPopover.icon}
            size={shownPopover.window.size}
            root={api.root}
            open={shownPopover === popover}
            onClose={() => layout.close(shownPopover.id)}
          >
            <shownPopover.window.Component />
          </PluginPopover>
        ) : null}

        {/* windows restored on load appear in place; ones opened later grow in */}
        <AnimatePresence initial={false}>
        {layout.mode === "window" ? layout.layout.open.map((id, index) => {
          const plugin = byId.get(id);
          if (!plugin?.window) return null;
          const { Component, size, title } = plugin.window;
          return (
            <FloatingWindow
              key={id}
              id={id}
              size={size}
              title={title ?? plugin.name}
              icon={plugin.icon}
              // clamped on every render, so a window saved on a bigger screen
              // (or after the browser shrank) never ends up out of reach
              rect={clampRect(
                size,
                layout.layout.rects[id] ?? defaultRect(size, index),
              )}
              stack={index}
              onFocus={() => layout.focus(id)}
              onClose={() => layout.close(id)}
              onRect={(rect) => layout.setRect(id, rect)}
            >
              <PluginBoundary plugin={id}>
                <Component />
              </PluginBoundary>
            </FloatingWindow>
          );
        }) : null}
        </AnimatePresence>

        <div
          ref={dock.dockRef}
          data-react-grab-ignore
          data-dock="toolbar"
          data-edge={edge}
          className="fixed z-[10000] h-max w-max"
          style={dock.style}
        >
          {/* the shape is react-grab's toolbar (MIT): one pill with the collapse chevron at its
              end, which folds to a small pill */}
          <div
            className={`flex items-center bg-surface-glass text-xs text-fg shadow-float backdrop-blur-lg backdrop-saturate-150 transition-[padding,border-radius] ${easeOutClass} motion-reduce:transition-none ${vertical ? "flex-col" : ""} rounded-full p-1 ${foldDurationClass(collapsed)}`}
          >
            <div
              className={`grid transition-[grid-template-columns,grid-template-rows,opacity] ${easeOutClass} motion-reduce:transition-none ${foldDurationClass(collapsed)} ${
                vertical
                  ? collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
                  : collapsed ? "grid-cols-[0fr]" : "grid-cols-[1fr]"
              } ${collapsed ? "pointer-events-none opacity-0" : "opacity-100"}`}
            >
              <div className="min-h-0 min-w-0 overflow-hidden">
                <ToolbarStrip
                  aria-label="Dev tools"
                  orientation={vertical ? "vertical" : "horizontal"}
                  inert={collapsed}
                  className={`relative flex items-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                    vertical
                      ? `max-h-[calc(100dvh-6rem)] w-max flex-col gap-1 overflow-y-auto overscroll-y-contain ${UPRIGHT}`
                      : "w-max max-w-[calc(100vw-4.5rem)] gap-1 overflow-x-auto overscroll-x-contain max-sm:gap-0"
                  }`}
                >
            {pinned.map((plugin, index) => (
              <PluginBoundary key={plugin.id} plugin={plugin.id}>
                <ItemMenu
                  plugin={plugin}
                  onOpen={() => run(plugin)}
                  onUnpin={() => layout.setPinned(plugin.id, false)}
                >
                  {plugin.Item ? (
                    <plugin.Item />
                  ) : (
                    <DefaultItem
                      plugin={plugin}
                      api={api}
                      open={layout.isOpen(plugin.id)}
                      onToggle={() => layout.toggle(plugin.id)}
                    />
                  )}
                </ItemMenu>
                {index < pinned.length - 1 ? (
                  <ToolbarSeparator className={separator} />
                ) : null}
              </PluginBoundary>
            ))}

            <ToolbarSeparator className={`${separator} ${vertical ? "my-1" : "mx-1"}`} />

            <MoreButton open={settingsOpen} onOpen={() => setSettingsOpen(true)} />

            {plugins.map((plugin) =>
              plugin.Status ? (
                <PluginBoundary key={plugin.id} plugin={plugin.id}>
                  {/* a readout is too wide for the upright Toolbar: still read out, not drawn */}
                  <div className={vertical ? "sr-only" : "contents"}>
                    <plugin.Status />
                  </div>
                </PluginBoundary>
              ) : null,
            )}
                </ToolbarStrip>
              </div>
            </div>
            <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  onPointerDown={dock.startDrag}
                  onKeyDown={dock.onKeyDown}
                  aria-label={collapsed ? "Show dev tools" : "Hide dev tools"}
                  aria-expanded={!collapsed}
                  aria-keyshortcuts={ariaKeyshortcuts(COLLAPSE_SHORTCUT)}
                  onClick={toggleCollapsed}
                />
              }
              className={`flex shrink-0 cursor-grab touch-none select-none items-center justify-center gap-1.5 rounded-full text-xs font-medium text-fg hover:bg-hover focus-visible:outline-none active:cursor-grabbing ${
                collapsed
                  ? vertical ? "h-12 w-8" : "h-8 min-w-12 px-3"
                  : vertical ? "h-6 w-8" : "h-8 w-6"
              }`}
            >
              <motion.span
                initial={false}
                animate={{ rotate: CHEVRON[edge] + (collapsed ? 180 : 0) }}
                transition={spring.fast}
                className="inline-flex"
              >
                <ChevronDownIcon className="size-3.5 text-fg-icon" aria-hidden="true" />
              </motion.span>
              {collapsed && !vertical ? (
                <motion.span
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring.fast}
                  className="inline-flex items-center gap-1.5"
                >
                  {plugins.map((plugin) =>
                    plugin.ChipStatus ? (
                      <PluginBoundary key={plugin.id} plugin={plugin.id}>
                        <plugin.ChipStatus />
                      </PluginBoundary>
                    ) : null,
                  )}
                </motion.span>
              ) : null}
            </TooltipTrigger>
            <TooltipContent side={popupSide} sideOffset={8} className={`${tooltipClass} flex-col items-start`}>
              <span className="flex items-center gap-2">
                {collapsed ? "Show the toolbar" : "Collapse the toolbar"}
                <kbd className={kbdClass}>{collapseLabel()}</kbd>
              </span>
              <span className="flex items-center gap-2 text-fg-secondary">
                Hide everything
                <kbd className={kbdClass}>{hideLabel()}</kbd>
              </span>
              <span className="text-fg-secondary max-sm:hidden">Drag to any edge · Alt+arrows move</span>
            </TooltipContent>
            </Tooltip>
          </div>
        </div>
        </DockEdgeContext.Provider>
        </div>
      </ToolbarPortal>
      </MotionConfig>
    </ToolbarContext.Provider>
  );
}

function collectDebugContext(plugins: readonly DevBeltPlugin[]): DebugEntry[] {
  const entries = plugins.flatMap((p) => {
    try {
      return p.debugContext?.() ?? [];
    } catch {
      return [];
    }
  });
  return entries.some((e) => e.label === "Page")
    ? entries
    : [{ label: "Page", value: window.location.href }, ...entries];
}
