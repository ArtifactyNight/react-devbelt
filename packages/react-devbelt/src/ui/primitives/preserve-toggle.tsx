"use client";

import { useSyncExternalStore } from "react";
import { Toggle } from "@ui-sdk/react/toggle";

import { chipClass } from "./styles";

/** Whether a log survives a page reload. Off until the person turns it on. */
export function PreserveToggle({
  subscribe,
  get,
  set,
}: {
  subscribe: (listener: () => void) => () => void;
  get: () => boolean;
  set: (on: boolean) => void;
}) {
  const preserve = useSyncExternalStore(subscribe, get, () => false);
  return (
    <Toggle
      pressed={preserve}
      onPressedChange={set}
      title="Keep this log when the page reloads"
      className={chipClass}
    >
      Preserve log
    </Toggle>
  );
}
