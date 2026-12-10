"use client";

import { bindDrag } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { XIcon } from "lucide-react";
import { motion, useIsPresent, type MotionStyle } from "motion/react";
import { useEffect, useRef } from "react";

import type { WindowSize } from "../../plugin-api";
import { iconButtonClass } from "../primitives/styles";
import { useDockEdge } from "../toolbar/dock-edge";
import { clampRect, type Rect } from "../toolbar/use-dev-layout";
import { spring } from "../vendor/fluid-functionalism/springs";

const DRAG_THRESHOLD = 4;
const STEP = 8;
const LARGE_STEP = 40;
// above the viewport frame (9000), below Grab's picker and the dock
const BASE_Z = 9100;

type Edge = "e" | "s" | "se";

// A window grows out of the side the toolbar is docked on, where it was opened from.
const ORIGIN = {
  bottom: "50% 100%",
  top: "50% 0%",
  left: "0% 50%",
  right: "100% 50%",
} as const;

type Props = {
  id: string;
  size: WindowSize;
  title: string;
  icon: React.ReactNode;
  rect: Rect;
  // position in the stack, 0 is the back
  stack: number;
  onFocus: () => void;
  onClose: () => void;
  onRect: (rect: Rect) => void;
  children: React.ReactNode;
};

/**
 * A panel that floats over the page: drag it by its header, resize it from
 * the right edge, bottom edge or corner, click anywhere to bring it to the
 * front. Moves write CSS variables directly, so a drag costs no render.
 */
export function FloatingWindow({
  id,
  size,
  title,
  icon,
  rect,
  stack,
  onFocus,
  onClose,
  onRect,
  children,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const edge = useDockEdge();
  // false while it plays its close: by then the window is gone for people and assistive tech,
  // so it takes no focus, presses or Esc, and drops out of the accessibility tree
  const present = useIsPresent();
  const current = useRef(rect);
  const stop = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    current.current = rect;
  }, [rect]);
  useEffect(() => () => stop.current?.(), []);

  const paint = (next: Rect) => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--x", `${next.x}px`);
    el.style.setProperty("--y", `${next.y}px`);
    el.style.setProperty("--w", `${next.width}px`);
    el.style.setProperty("--h", `${next.height}px`);
  };

  const drag = (
    event: React.PointerEvent<HTMLElement>,
    to: (from: Rect, dx: number, dy: number) => Rect,
  ) => {
    if (event.button !== 0) return;
    stop.current?.();
    const from = current.current;
    const origin = { x: event.clientX, y: event.clientY };
    let latest = from;
    stop.current = bindDrag(event.currentTarget, event.nativeEvent, {
      threshold: DRAG_THRESHOLD,
      cancelOnEscape: true,
      onMove: ({ x, y }) => {
        latest = clampRect(size, to(from, x - origin.x, y - origin.y));
        paint(latest);
      },
      onEnd: (_event, canceled) => {
        if (canceled) paint(from);
        else onRect(latest);
      },
    });
  };

  const startMove = (event: React.PointerEvent<HTMLElement>) => {
    // buttons in the header are for pressing, not dragging, except the title,
    // which fills most of the header and is also the drag handle
    const button = (event.target as HTMLElement).closest("button");
    if (button && !button.hasAttribute("data-drag-handle")) return;
    drag(event, (from, dx, dy) => ({
      ...from,
      x: from.x + dx,
      y: from.y + dy,
    }));
  };

  const startResize =
    (edge: Edge) => (event: React.PointerEvent<HTMLElement>) =>
      drag(event, (from, dx, dy) => ({
        ...from,
        width: edge.includes("e") ? from.width + dx : from.width,
        height: edge.includes("s") ? from.height + dy : from.height,
      }));

  // Alt+arrows move the window, Alt+Shift+arrows move it further, and adding
  // Ctrl resizes it, so none of it needs a pointer.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!event.altKey) return;
    const delta = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? LARGE_STEP : STEP;
    const from = current.current;
    onRect(
      event.ctrlKey
        ? {
            ...from,
            width: from.width + delta.x * step,
            height: from.height + delta.y * step,
          }
        : { ...from, x: from.x + delta.x * step, y: from.y + delta.y * step },
    );
  };

  const { minWidth, minHeight } = size;

  return (
    // Opens on `spring.slow` (a large surface), closes on its quicker exit tween. Only scale and
    // opacity move, so the CSS-variable position a drag writes is never touched; reduced motion
    // keeps the fade.
    <motion.section
      ref={ref}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: spring.slow.exit }}
      transition={spring.slow}
      inert={!present}
      aria-hidden={present ? undefined : true}
      aria-label={title}
      data-react-grab-ignore
      data-devbelt-window={id}
      onPointerDownCapture={onFocus}
      className="pointer-events-auto fixed top-(--y) aria-hidden:pointer-events-none left-(--x) flex h-(--h) w-(--w) flex-col overflow-hidden rounded-xl border border-line bg-surface text-xs text-fg shadow-2xl"
      style={
        {
          "--x": `${rect.x}px`,
          "--y": `${rect.y}px`,
          "--w": `${rect.width}px`,
          "--h": `${rect.height}px`,
          // never wider or taller than the screen, whatever the plugin asks for: on a phone the
          // plugin's minimum would otherwise push the window off the edge
          minWidth: `min(${minWidth}px, calc(100vw - 1rem))`,
          minHeight: `min(${minHeight}px, calc(100dvh - 1rem))`,
          zIndex: BASE_Z + stack,
          transformOrigin: ORIGIN[edge],
        } as MotionStyle
      }
    >
      <header
        onPointerDown={startMove}
        className="flex shrink-0 cursor-grab touch-none items-center gap-2 border-b border-line bg-surface-header px-2 py-1.5 select-none active:cursor-grabbing"
      >
        <span className="text-fg-icon" aria-hidden="true">
          {icon}
        </span>
        {/* The whole header drags the window. The title is also a button, so the keyboard can move it. */}
        <h2 className="min-w-0 flex-1 text-xs font-semibold">
          <Button
            aria-label={`Move ${title}`}
            data-drag-handle=""
            title="Drag the header to move · Alt+arrows nudge · add Ctrl to resize"
            onKeyDown={onKeyDown}
            className="block w-full cursor-grab truncate rounded-md px-1 py-0.5 text-start focus-visible:outline-none active:cursor-grabbing"
          >
            {title}
          </Button>
        </h2>
        <Button
          aria-label={`Close ${title}`}
          onClick={onClose}
          className={`${iconButtonClass} relative after:absolute after:-inset-1 size-6`}
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {/* Resize handles. Hovering (or dragging) one thickens that edge, so you can see what you grab. */}
      <div
        aria-hidden="true"
        onPointerDown={startResize("e")}
        // a phone-width window has no width to give, and the strip would swallow scrolls
        className="group absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none max-sm:hidden"
      >
        <span className="pointer-events-none absolute inset-y-3 right-0 w-[3px] rounded-full bg-accent opacity-0 transition-opacity duration-80 group-hover:opacity-100 group-active:opacity-100" />
      </div>
      <div
        aria-hidden="true"
        onPointerDown={startResize("s")}
        className="group absolute inset-x-0 bottom-0 h-3 cursor-ns-resize touch-none"
      >
        <span className="pointer-events-none absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-accent opacity-0 transition-opacity duration-80 group-hover:opacity-100 group-active:opacity-100" />
      </div>
      <div
        aria-hidden="true"
        onPointerDown={startResize("se")}
        className="group absolute right-0 bottom-0 size-8 cursor-nwse-resize touch-none"
      >
        {/* the corner arc follows the window's own rounded corner */}
        <span className="pointer-events-none absolute right-0 bottom-0 size-4 rounded-br-xl border-r-[3px] border-b-[3px] border-accent opacity-0 transition-opacity duration-80 group-hover:opacity-100 group-active:opacity-100" />
      </div>
    </motion.section>
  );
}
