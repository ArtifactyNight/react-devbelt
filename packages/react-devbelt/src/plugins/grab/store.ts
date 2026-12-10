"use client";

import { useSyncExternalStore } from "react";

// Grab (copy an element) and Open in editor share one picker over the page,
// so only one of them is on at a time: turning one on turns the other off.

export type PickMode = "copy" | "open";

type PickState = {
  active: PickMode | null;
  /** The line an Item shows for a moment after a pick, e.g. "Copied". */
  result: { mode: PickMode; line: string } | null;
};

const RESULT_MS = 1_500;
const TOGGLE_EVENT = "devbelt:pick-toggle";

let state: PickState = { active: null, result: null };
const SERVER: PickState = { active: null, result: null };
const listeners = new Set<() => void>();

const set = (next: Partial<PickState>) => {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const usePickState = () =>
  useSyncExternalStore(subscribe, () => state, () => SERVER);

/** Turns the picker on in `mode`, or off. */
export function setPicking(mode: PickMode | null) {
  set({ active: mode });
}

/** Turns `mode` on, or off when it is already on. */
function togglePicking(mode: PickMode) {
  setPicking(state.active === mode ? null : mode);
}

/** Closes the picker and shows `line` on the Item for `mode` for a moment. */
export function showResult(mode: PickMode, line: string | null) {
  set({ active: null, result: line ? { mode, line } : null });
  if (line) {
    window.setTimeout(() => {
      if (state.result?.line === line) set({ result: null });
    }, RESULT_MS);
  }
}

/**
 * A shortcut key that toggles `mode` from any frame: the viewport frame
 * forwards it to the top window, which owns the picker.
 */
export function forwardToggle(mode: PickMode) {
  try {
    (window.top ?? window).dispatchEvent(new CustomEvent(TOGGLE_EVENT, { detail: mode }));
  } catch {
    window.dispatchEvent(new CustomEvent(TOGGLE_EVENT, { detail: mode }));
  }
}

/** Listens, in the top window only, for toggles forwarded by `forwardToggle`. */
export function listenForToggles(mode: PickMode) {
  if (window.self !== window.top) return () => {};
  const onToggle = (event: Event) => {
    if ((event as CustomEvent<PickMode>).detail === mode) togglePicking(mode);
  };
  window.addEventListener(TOGGLE_EVENT, onToggle);
  return () => window.removeEventListener(TOGGLE_EVENT, onToggle);
}
