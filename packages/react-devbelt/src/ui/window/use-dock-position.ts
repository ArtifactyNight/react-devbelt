"use client";

import { bindDrag } from "@ui-sdk/core";
import { animate, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { readJson, writeString, writeJson } from "../../core/storage";
import { isVerticalEdge, type DockEdge } from "../toolbar/dock-edge";
import { spring } from "../vendor/fluid-functionalism/springs";

/** Where the Toolbar rests: an edge, and how far along it (0 to 1). */
export type Dock = { edge: DockEdge; ratio: number };

const STORAGE_KEY = "dock";
const HOME: Dock = { edge: "bottom", ratio: 0.5 };
const GAP = 16;
const STEP = 8;
const LARGE_STEP = 40;
const DRAG_THRESHOLD = 4;
// a drop this close to the middle of an edge lands exactly on it
const CENTER_SNAP = 24;
// how far ahead a flick is projected when picking the edge, in milliseconds
const FLICK_MS = 150;
// the snap after a drop, from react-grab's toolbar (MIT, https://github.com/aidenybai/react-grab)

const EDGES: readonly DockEdge[] = ["top", "bottom", "left", "right"];

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

function read(): Dock {
  const parsed = readJson<Partial<Dock> | null>(STORAGE_KEY, null);
  return parsed && EDGES.includes(parsed.edge as DockEdge) && Number.isFinite(parsed.ratio)
    ? { edge: parsed.edge as DockEdge, ratio: clamp(parsed.ratio as number, 0, 1) }
    : HOME;
}

function write(dock: Dock) {
  if (dock.edge === HOME.edge && dock.ratio === HOME.ratio) writeString(STORAGE_KEY, null);
  else writeJson(STORAGE_KEY, dock);
}

function nearestEdge(x: number, y: number): DockEdge {
  const distance: Record<DockEdge, number> = {
    bottom: window.innerHeight - y,
    top: y,
    left: x,
    right: window.innerWidth - x,
  };
  return (["bottom", "top", "left", "right"] as const).reduce((best, edge) =>
    distance[edge] < distance[best] ? edge : best,
  );
}

/**
 * CSS that places the dock. Percentages do the work, so a window resize or a change in the
 * Toolbar's size keeps it on its edge without measuring.
 */
function placement({ edge, ratio }: Dock): CSSProperties {
  const gap =
    edge === "bottom"
      ? `max(${GAP}px, env(safe-area-inset-bottom))`
      : `${GAP}px`;
  const along = `calc(${GAP}px + (100% - ${GAP * 2}px) * ${ratio})`;
  const back = `${-ratio * 100}%`;
  return isVerticalEdge(edge)
    ? { [edge]: gap, top: along, translate: `0 ${back}` }
    : { [edge]: gap, left: along, translate: `${back} 0` };
}

/**
 * Lets the Toolbar be dragged to any edge of the window. The drag writes a transform straight
 * to the dock, so it costs no render per pointer move; on release it snaps to the nearest edge.
 */
export function useDockPosition() {
  const dockRef = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<Dock>(read);
  const stopDrag = useRef<(() => void) | undefined>(undefined);
  // where the dock was before a move (or where it was let go), so the move can start from there
  const dropped = useRef<DOMRect | null>(null);
  const settle = useRef<AnimationPlaybackControls | undefined>(undefined);

  const commit = (next: Dock) => {
    dropped.current ??= dockRef.current?.getBoundingClientRect() ?? null;
    setDock(next);
    write(next);
  };

  const follow = (x: number, y: number) => {
    const element = dockRef.current;
    if (element) element.style.transform = x || y ? `translate(${x}px, ${y}px)` : "";
  };

  useEffect(
    () => () => {
      stopDrag.current?.();
      settle.current?.stop();
    },
    [],
  );

  useLayoutEffect(() => {
    const from = dropped.current;
    const element = dockRef.current;
    dropped.current = null;
    if (!from || !element) return;
    settle.current?.stop();
    follow(0, 0);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const to = element.getBoundingClientRect();
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    if (!x && !y) return;
    // FLIP: the dock is already at its new place; it slides there from the old one on
    // `spring.slow`, the tier for the largest surface, with a transform only
    settle.current = animate(element, { x: [x, 0], y: [y, 0] }, spring.slow);
  }, [dock]);

  const startDrag = (event: React.PointerEvent<HTMLElement>) => {
    const element = dockRef.current;
    if (event.button !== 0 || !element) return;
    stopDrag.current?.();
    settle.current?.stop();
    const box = element.getBoundingClientRect();
    const origin = { x: event.clientX, y: event.clientY };
    let last = { ...origin, time: performance.now() };
    let velocity = { x: 0, y: 0 };
    stopDrag.current = bindDrag(event.currentTarget, event.nativeEvent, {
      threshold: DRAG_THRESHOLD,
      cancelOnEscape: true,
      onMove: ({ x, y }) => {
        const time = performance.now();
        const elapsed = Math.max(time - last.time, 1);
        velocity = { x: (x - last.x) / elapsed, y: (y - last.y) / elapsed };
        last = { x, y, time };
        follow(x - origin.x, y - origin.y);
      },
      onEnd: (_event, canceled) => {
        if (canceled) return follow(0, 0);
        // a pointer that rested before release has no flick left in it
        const flick = performance.now() - last.time < 100 ? FLICK_MS : 0;
        const edge = nearestEdge(
          clamp(last.x + velocity.x * flick, 0, window.innerWidth),
          clamp(last.y + velocity.y * flick, 0, window.innerHeight),
        );
        const vertical = isVerticalEdge(edge);
        const turned = vertical !== isVerticalEdge(dock.edge);
        const length = Math.max(box.width, box.height);
        const size = vertical ? window.innerHeight : window.innerWidth;
        // along the same axis the dock keeps its offset from the pointer; after a turn
        // it centres on the pointer
        const start = turned
          ? (vertical ? last.y : last.x) - length / 2
          : vertical
            ? box.top + last.y - origin.y
            : box.left + last.x - origin.x;
        const room = size - GAP * 2 - length;
        const centred = Math.abs(start + length / 2 - size / 2) <= CENTER_SNAP;
        const ratio = centred || room <= 0 ? 0.5 : clamp((start - GAP) / room, 0, 1);
        dropped.current = element.getBoundingClientRect();
        commit({ edge, ratio });
      },
    });
  };

  // Alt+arrows: along the edge they nudge (Shift for a bigger step), across it they move the
  // dock to that edge, and pushing past an end turns the corner.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!event.altKey) return;
    const arrows: Partial<Record<string, DockEdge>> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowUp: "top",
      ArrowDown: "bottom",
    };
    const target = arrows[event.key];
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const vertical = isVerticalEdge(dock.edge);
    if (vertical === isVerticalEdge(target)) {
      if (target !== dock.edge) commit({ edge: target, ratio: dock.ratio });
      return;
    }
    const forward = target === "right" || target === "bottom";
    if (dock.ratio === (forward ? 1 : 0)) return commit({ edge: target, ratio: 0.5 });
    const element = dockRef.current;
    const box = element?.getBoundingClientRect();
    const room =
      (vertical ? window.innerHeight - (box?.height ?? 0) : window.innerWidth - (box?.width ?? 0)) -
      GAP * 2;
    const step = (event.shiftKey ? LARGE_STEP : STEP) / Math.max(room, 1);
    commit({ edge: dock.edge, ratio: clamp(dock.ratio + (forward ? step : -step), 0, 1) });
  };

  return {
    dockRef,
    edge: dock.edge,
    style: placement(dock),
    startDrag,
    onKeyDown,
    reset: () => commit(HOME),
  };
}
