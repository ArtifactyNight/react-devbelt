"use client";

import { ListHighlight } from "../primitives/list-highlight";

/**
 * One highlight for a menu that glides from row to row (Fluid Functionalism's fluid hover).
 * Render it as the first child of the menu's content, and give rows `relative` so they sit
 * above it. See `ListHighlight`.
 */
export function MenuHighlight() {
  return <ListHighlight />;
}
