"use client";

import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { Toggle } from "@ui-sdk/react/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import { CopyIcon } from "lucide-react";

import { formatRecentProblems } from "../../core/debug-bundle";
import { definePlugin } from "../../plugin-api";
import { MorphText } from "../../ui/primitives/morph-text";
import { kbdClass, toolbarItemClass, tooltipClass } from "../../ui/primitives/styles";
import { usePopupSide, useVerticalDock } from "../../ui/toolbar/dock-edge";
import { presetOf, useViewportState } from "../viewport/store";
import { DevGrabPicker, type GrabOutcome } from "./dev-grab-picker";
import {
  forwardToggle,
  listenForToggles,
  setPicking,
  showResult,
  usePickState,
} from "./store";

const GRAB_KEY = "g";

/** Turns the picker on or off from anywhere. */
export function setGrabbing(active: boolean) {
  setPicking(active ? "copy" : null);
}

function finish(result: GrabOutcome) {
  if (result === "cancelled") return showResult("copy", null);
  showResult("copy", result === "copied" ? "Copied" : "Copy failed");
}

function GrabItem() {
  const side = usePopupSide();
  const vertical = useVerticalDock();
  const { active, result } = usePickState();
  const line = result?.mode === "copy" ? result.line : null;
  return (
    <Tooltip shortcut={GRAB_KEY}>
      <TooltipTrigger
        render={
          <Toggle
            aria-label="Grab element"
            pressed={active === "copy"}
            onPressedChange={setGrabbing}
          />
        }
        className={`${toolbarItemClass} data-pressed:bg-accent/20 data-pressed:[&_svg]:text-accent-fg`}
      >
        <CopyIcon className="size-4" aria-hidden="true" />
        {line ? (
          <span className={vertical ? "sr-only" : "text-accent-fg"}>
            <MorphText>{line}</MorphText>
          </span>
        ) : null}
      </TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={8}
        className={`${tooltipClass} flex-col items-start`}
      >
        <span className="flex items-center gap-2 font-medium">
          <CopyIcon className="size-3.5 text-accent-fg" aria-hidden="true" />
          Copy element for AI
          <TooltipShortcut className={kbdClass} />
        </span>
        <span className="text-fg-secondary">
          Click to copy · drag for a region · ⌘/Ctrl+click for several
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

function GrabOverlay() {
  const { active } = usePickState();
  const viewport = useViewportState();
  if (active !== "copy") return null;
  return (
    <DevGrabPicker
      viewportLabel={presetOf(viewport)?.label ?? "Full"}
      appendix={
        viewport.display.attachProblems ? () => formatRecentProblems() : undefined
      }
      onDone={finish}
    />
  );
}

/** Point at an element to copy it, its component stack and source location for an AI assistant (key G). */
export function grab() {
  return definePlugin({
    id: "grab",
    name: "Grab element",
    icon: <CopyIcon className="size-4" aria-hidden="true" />,
    install() {
      // G turns Grab on or off, from any frame. Plain letters never fire while someone types.
      const off = registerShortcut(GRAB_KEY, () => forwardToggle("copy"));
      const stop = listenForToggles("copy");
      // load React Grab's instrumentation early so component stacks resolve
      void import("react-grab/primitives");
      return () => {
        off();
        stop();
      };
    },
    Item: GrabItem,
    Overlay: GrabOverlay,
    run: () => setGrabbing(true),
  });
}
