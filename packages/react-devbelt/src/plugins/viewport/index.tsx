"use client";

import { useCallback, useState } from "react";
import { motion } from "motion/react";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import {
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
} from "@ui-sdk/react/menu";
import {
  CheckIcon,
  ExpandIcon,
  LaptopIcon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  RulerIcon,
  SmartphoneIcon,
  TabletIcon,
  type LucideIcon,
} from "lucide-react";

import { text } from "../../core/agent-tools";
import {
  VIEWPORT_SELECT_EVENT,
  VIEWPORTS,
} from "../../core/viewports";
import { definePlugin } from "../../plugin-api";
import { MorphText } from "../../ui/primitives/morph-text";
import {
  menuIndicatorClass,
  menuItemClass,
  menuLabelClass,
  menuIconClass,
} from "../../ui/toolbar/menu-styles";
import { spring } from "../../ui/vendor/fluid-functionalism/springs";
import { kbdClass, toolbarItemClass, tooltipClass } from "../../ui/primitives/styles";
import { DeviceFrame, fitScale, useWindowArea } from "./device-frame";
import {
  getFrameWindow,
  getViewportState,
  listenForViewportSelection,
  presetOf,
  selectViewport,
  useViewportState,
} from "./store";
import { usePopupSide, useVerticalDock } from "../../ui/toolbar/dock-edge";
import { SettingsChoices } from "../../ui/settings/parts";

// Shortcuts are registered in every frame and routed to the top window, so
// 1–6 still work while focus is inside the viewport iframe.
function registerShortcuts() {
  const offs = VIEWPORTS.map((v) =>
    registerShortcut(v.keys, () => selectViewport(v.id)),
  );
  return () => offs.forEach((off) => off());
}

function ViewportItem() {
  const state = useViewportState();
  const preset = presetOf(state);
  const activeId = preset?.id ?? "full";
  const side = usePopupSide();
  const vertical = useVerticalDock();

  return (
    <div className="relative flex items-center">
      <ToggleGroup
        aria-label="Viewport"
        value={[activeId]}
        deselectable={false}
        orientation={vertical ? "vertical" : "horizontal"}
        onValueChange={([value]) => {
          if (value) selectViewport(value);
        }}
        className={`flex items-center gap-0.5 ${vertical ? "flex-col" : ""}`}
      >
        {VIEWPORTS.map((v) => (
          <Tooltip key={v.id} shortcut={v.keys}>
            <TooltipTrigger
              render={<Toggle value={v.id} aria-label={v.label} />}
              className={`${toolbarItemClass} px-3 max-sm:px-1.5 data-pressed:text-fg-inverse data-pressed:[&_svg]:text-fg-inverse! data-pressed:hover:bg-transparent`}
            >
              {/* one pill, shared by the toggles: it glides to the pressed one, on transforms only */}
              {v.id === activeId ? (
                <motion.span
                  layoutId="devbelt-viewport-pill"
                  aria-hidden="true"
                  transition={spring.moderate}
                  className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-inverse shadow-sm"
                />
              ) : null}
              {/* a phone has no room for six labels: icons only below the sm breakpoint */}
              <ViewportGlyph id={v.id} className={`size-4 ${vertical ? "" : "sm:hidden"}`} />
              <span className={vertical ? "sr-only" : "max-sm:hidden"}>{v.label}</span>
            </TooltipTrigger>
            <TooltipContent side={side} sideOffset={8} className={tooltipClass}>
              {v.label}
              {v.width ? (
                <span className="text-fg-tertiary tabular-nums">
                  {v.width}×{v.height}
                </span>
              ) : null}
              <TooltipShortcut className={kbdClass} />
            </TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
    </div>
  );
}

function ViewportOverlay() {
  const state = useViewportState();
  const preset = presetOf(state);
  const area = useWindowArea();
  const { selected, src } = state;
  const device =
    preset?.width && preset.height && src
      ? { label: preset.label, width: preset.width, height: preset.height, src }
      : null;

  // the last framed device, kept while the Frame travels back to the full page
  const [kept, setKept] = useState(device);
  if (
    device &&
    (device.label !== kept?.label ||
      device.width !== kept.width ||
      device.height !== kept.height ||
      device.src !== kept.src)
  ) {
    setKept(device);
  }
  const release = useCallback(() => setKept(null), []);
  const framed = device ?? kept;

  return (
    <>
      {framed ? (
        <DeviceFrame
          device={framed}
          leaving={!device}
          area={area}
          // a Frame restored on page load was not just selected, and does not move
          fromFull={selected}
          onLeft={release}
        />
      ) : null}
    </>
  );
}

const VIEWPORT_ICONS: Record<string, LucideIcon> = {
  full: ExpandIcon,
  mobile: SmartphoneIcon,
  ipad: TabletIcon,
  macbook: LaptopIcon,
  pc: MonitorIcon,
  custom: RulerIcon,
};

function ViewportGlyph({ id, className }: { id: string; className?: string }) {
  const Icon = VIEWPORT_ICONS[id] ?? MonitorIcon;
  return <Icon className={className} aria-hidden="true" />;
}

function ViewportMenuSection() {
  const state = useViewportState();
  return (
    <MenuRadioGroup
      name="viewport"
      value={presetOf(state)?.id ?? "full"}
      onValueChange={selectViewport}
    >
      <MenuGroupLabel className={menuLabelClass}>Viewport</MenuGroupLabel>
      {VIEWPORTS.map((v) => {
        const Icon = VIEWPORT_ICONS[v.id] ?? MonitorIcon;
        return (
          <MenuRadioItem key={v.id} value={v.id} className={menuItemClass}>
            <MenuItemIndicator keepMounted className={menuIndicatorClass}>
              <CheckIcon className="size-3.5" aria-hidden="true" />
            </MenuItemIndicator>
            <Icon className={menuIconClass} aria-hidden="true" />
            {v.label}
          </MenuRadioItem>
        );
      })}
    </MenuRadioGroup>
  );
}

function ViewportStatus() {
  const preset = presetOf(useViewportState());
  const area = useWindowArea();
  const scale =
    preset?.width && preset.height ? fitScale(area, preset.width, preset.height) : 1;
  return preset?.width ? (
    <span className="px-2 text-fg tabular-nums">
      <MorphText>
        {`${preset.width}×${preset.height}${scale < 1 ? ` · ${Math.round(scale * 100)}%` : ""}`}
      </MorphText>
    </span>
  ) : null;
}

function ViewportChip() {
  const preset = presetOf(useViewportState());
  return (
    <>
      <MorphText>{preset?.label ?? "Full"}</MorphText>
      {preset?.width ? (
        <MorphText className="text-fg-secondary tabular-nums">
          {`${preset.width}×${preset.height}`}
        </MorphText>
      ) : null}
    </>
  );
}

function ViewportSettings() {
  const state = useViewportState();
  return (
    <SettingsChoices
      title="Viewport"
      value={presetOf(state)?.id ?? "full"}
      onValueChange={selectViewport}
      options={VIEWPORTS.map((v) => ({
        value: v.id,
        label: v.label,
        icon: <ViewportGlyph id={v.id} className={menuIconClass} />,
        hint: v.width ? `${v.width}×${v.height}` : undefined,
      }))}
    />
  );
}

/** The device frame: pick Mobile, iPad, MacBook, PC or a custom size (keys 1–6). */
export function viewport() {
  return definePlugin({
    id: "viewport",
    name: "Viewport",
    icon: <MonitorSmartphoneIcon className="size-4" aria-hidden="true" />,
    separatorAfter: true,
    install() {
      const offShortcuts = registerShortcuts();
      const offListen =
        window.self === window.top ? listenForViewportSelection() : undefined;
      return () => {
        offShortcuts();
        offListen?.();
      };
    },
    Item: ViewportItem,
    Overlay: ViewportOverlay,
    MenuSection: ViewportMenuSection,
    settings: { Component: ViewportSettings, keywords: ["device", "frame", "responsive", ...VIEWPORTS.map((v) => v.label)] },
    Status: ViewportStatus,
    ChipStatus: ViewportChip,
    debugContext() {
      const state = getViewportState();
      const preset = presetOf(state);
      let page = window.location.href;
      try {
        page = getFrameWindow()?.location.href ?? page;
      } catch {
        // cross-origin frame: keep the top page's address
      }
      return [
        { label: "Page", value: page },
        {
          label: "Viewport",
          value: preset?.width
            ? `${preset.label} ${preset.width}×${preset.height}`
            : `Full ${window.innerWidth}×${window.innerHeight}`,
        },
      ];
    },
    agentTools: [
      {
        name: "devbelt_set_viewport",
        description:
          "Frame the page at a device size to check responsive layout. Use `full` to remove the frame.",
        inputSchema: {
          type: "object",
          properties: {
            viewport: { type: "string", enum: VIEWPORTS.map((v) => v.id) },
          },
          required: ["viewport"],
        },
        // Changes only the framing of the page, so it is not gated (ADR 0003).
        annotations: { readOnlyHint: false },
        run: (input) => {
          const target = VIEWPORTS.find((v) => v.id === input.viewport);
          if (!target) {
            return text(
              `Unknown viewport. Use one of: ${VIEWPORTS.map((v) => v.id).join(", ")}.`,
            );
          }
          window.dispatchEvent(
            new CustomEvent(VIEWPORT_SELECT_EVENT, { detail: target.id }),
          );
          return text(
            `Viewport set to ${target.label}${target.width ? ` (${target.width}×${target.height})` : ""}.`,
          );
        },
      },
    ],
  });
}

export { getFrameDocument, getFrameWindow, patchDisplay, selectViewport, useViewportState, presetOf } from "./store";
