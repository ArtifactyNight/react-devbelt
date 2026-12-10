"use client";

import { useEffect, useRef, useState } from "react";

import { FluidHoverHighlight } from "../vendor/fluid-functionalism/fluid-hover-highlight";
import type { ItemRect } from "../vendor/fluid-functionalism/use-fluid-hover";

const same = (a: ItemRect | null, b: ItemRect) =>
  !!a && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;

/**
 * One fill for a ui-sdk menu or listbox that glides from row to row (Fluid
 * Functionalism's fluid hover). ui-sdk owns which row is highlighted or
 * selected, for the pointer and the keyboard alike, and marks it with `attr`;
 * this follows that mark instead of tracking the pointer itself, so arrows,
 * hover and clicks move the same fill.
 *
 * Render it as the first child of the menu or listbox, which must be
 * `relative`, and give rows `relative` so they sit above it. Rows keep no
 * background of their own for that state: the fill is the state.
 *
 * - `data-highlighted` (default): the hover fill.
 * - `data-selected`: the selection fill. Pass its look in `className`.
 *
 * When rows are added, removed or resized, the fill snaps to where its row
 * went instead of gliding: that is a reflow, not a change of row.
 */
export function ListHighlight({
  attr = "data-highlighted",
  className = "z-0 rounded-md",
}: {
  attr?: "data-highlighted" | "data-selected";
  className?: string;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<ItemRect | null>(null);
  // steps when the fill appears after having been away, so it fades in where it
  // lands instead of sliding across the list from where it left
  const [session, setSession] = useState(0);
  const [glide, setGlide] = useState(true);

  useEffect(() => {
    const list = anchor.current?.parentElement;
    if (!list) return;
    let lit = false;
    const read = (moved: boolean) => {
      const row = list.querySelector<HTMLElement>(`[${attr}]`);
      if (!row) {
        if (lit) setRect(null);
        lit = false;
        return;
      }
      if (!lit) setSession((current) => current + 1);
      lit = true;
      setGlide(moved);
      const next = {
        top: row.offsetTop,
        left: row.offsetLeft,
        width: row.offsetWidth,
        height: row.offsetHeight,
      };
      setRect((current) => (same(current, next) ? current : next));
    };
    const observer = new MutationObserver((records) =>
      read(records.some((r) => r.type === "attributes" && r.attributeName === attr)),
    );
    observer.observe(list, {
      attributes: true,
      attributeFilter: [attr],
      childList: true,
      subtree: true,
    });
    const resize =
      typeof ResizeObserver === "function" ? new ResizeObserver(() => read(false)) : null;
    resize?.observe(list);
    read(false);
    return () => {
      observer.disconnect();
      resize?.disconnect();
    };
  }, [attr]);

  return (
    <>
      <span ref={anchor} hidden />
      <FluidHoverHighlight
        rect={rect}
        session={session}
        className={className}
        transition={glide ? undefined : false}
      />
    </>
  );
}
