"use client";

import { useMemo, type ReactNode } from "react";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
} from "@ui-sdk/react/popover";
import { XIcon } from "lucide-react";

import type { WindowSize } from "../../plugin-api";
import { PluginBoundary } from "../toolbar/plugin-boundary";
import { surfaceExitClass, surfaceMotionClass } from "../primitives/motion";
import { iconButtonClass } from "../primitives/styles";
import { useDockEdge, usePopupSide } from "../toolbar/dock-edge";

const MARGIN = 8;

type Props = {
  id: string;
  title: string;
  icon: ReactNode;
  size: WindowSize;
  /** Where the popover points: the plugin's toolbar item, else the toolbar. */
  root: Document | ShadowRoot;
  /** False plays the close before the popover unmounts itself. */
  open: boolean;
  onClose: () => void;
  children: ReactNode;
};

const findAnchor = (root: Document | ShadowRoot, id: string) =>
  root.querySelector(`[data-devbelt-item="${id}"]`) ??
  root.querySelector('[data-dock="toolbar"]');

// A press on the toolbar is the toolbar's to handle: its toggle closes this
// popover, and another tool's toggle replaces it. A press in Settings leaves it be.
const onToolbar = (event: Event | undefined) =>
  event
    ?.composedPath()
    .some(
      (node) =>
        node instanceof Element &&
        (node.hasAttribute("data-dock") || node.hasAttribute("data-devbelt-settings")),
    ) ??
  false;

/**
 * A plugin's Window shown as a popover on its toolbar item instead of a
 * floating window. Fixed at the Window's default size (or the room there is),
 * not draggable or resizable. Esc and a press outside close it.
 */
export function PluginPopover({
  id,
  title,
  icon,
  size,
  root,
  open,
  onClose,
  children,
}: Props) {
  const side = usePopupSide();
  const edge = useDockEdge();
  // Closing, the popover stays where it was: its item may be moving away (the toolbar folding
  // up), and a popover chasing it reads as a slide sideways rather than a close.
  const anchor = useMemo(() => {
    const element = findAnchor(root, id);
    if (open || !element) return element;
    const rect = element.getBoundingClientRect();
    return { getBoundingClientRect: () => rect };
  }, [open, root, id]);
  return (
    <Popover
      open={open}
      modal={false}
      onOpenChange={(next, details) => {
        if (next) return;
        if (details.reason !== "escape-key" && onToolbar(details.event)) {
          details.cancel();
          return;
        }
        onClose();
      }}
    >
      <PopoverContent
        anchor={anchor}
        side={side}
        align="center"
        sideOffset={12}
        initialFocus="content"
        data-react-grab-ignore
        data-devbelt-window={id}
        className={`m-0 flex flex-col overflow-hidden rounded-xl border border-line bg-surface p-0 text-xs text-fg shadow-2xl ${surfaceMotionClass} ${surfaceExitClass[edge]}`}
        style={{
          width: `min(${size.width}px, calc(100vw - ${MARGIN * 2}px))`,
          height: `min(${size.height}px, var(--available-height, 100dvh))`,
        }}
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface-header px-2 py-1.5">
          <span className="text-fg-icon" aria-hidden="true">
            {icon}
          </span>
          <PopoverTitle className="min-w-0 flex-1 truncate text-xs font-semibold">
            {title}
          </PopoverTitle>
          <PopoverClose
            aria-label={`Close ${title}`}
            className={`${iconButtonClass} relative after:absolute after:-inset-1 size-6`}
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </PopoverClose>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">
          <PluginBoundary plugin={id}>{children}</PluginBoundary>
        </div>
      </PopoverContent>
    </Popover>
  );
}
