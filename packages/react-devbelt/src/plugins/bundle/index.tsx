"use client";

import { MenuGroup, MenuGroupLabel, MenuItem } from "@ui-sdk/react/menu";
import { ClipboardListIcon } from "lucide-react";

import { text } from "../../core/agent-tools";
import { formatDebugBundle } from "../../core/debug-bundle";
import { definePlugin, type ToolbarApi } from "../../plugin-api";
import { useToolbar } from "../../ui/toolbar/context";
import { menuIconClass, menuItemClass, menuLabelClass } from "../../ui/toolbar/menu-styles";
import { MorphText } from "../../ui/primitives/morph-text";
import { AiToolIcon, createFlash, handOff } from "../ai-handoff";
import { SettingsAction, SettingsGroup } from "../../ui/settings/parts";

const flash = createFlash();

const bundleText = (api: ToolbarApi) =>
  formatDebugBundle(
    api.debugContext(),
    undefined,
    undefined,
    undefined,
    api.debugSections(),
  );

/** "Open in Cursor / Claude Code / Codex" for the bundle, in More tools. */
function BundleMenuSection() {
  const api = useToolbar();
  return (
    <MenuGroup>
      <MenuGroupLabel className={menuLabelClass}>
        Open debug bundle in
      </MenuGroupLabel>
      {api.aiTools.map((tool) => (
        <MenuItem
          key={tool.id}
          value={`bundle:${tool.id}`}
          className={menuItemClass}
          onSelect={() => {
            void handOff(tool, bundleText(api)).then(({ line }) =>
              flash.show(line),
            );
          }}
        >
          <AiToolIcon id={tool.id} className={menuIconClass} />
          {tool.label}
        </MenuItem>
      ))}
    </MenuGroup>
  );
}

function BundleSettings() {
  const api = useToolbar();
  return (
    <SettingsGroup title="Open debug bundle in">
      {api.aiTools.map((tool) => (
        <SettingsAction
          key={tool.id}
          label={tool.label}
          icon={<AiToolIcon id={tool.id} className={menuIconClass} />}
          onClick={() => {
            api.closeSettings();
            void handOff(tool, bundleText(api)).then(({ line }) => flash.show(line));
          }}
        />
      ))}
    </SettingsGroup>
  );
}

/** What the last "open in" did, at the end of the toolbar for a few seconds. */
function BundleStatus() {
  const line = flash.use();
  return line ? (
    <span className="px-2 text-fg">
      <MorphText>{line}</MorphText>
    </span>
  ) : null;
}

/** One button that copies page, viewport, errors and failed requests for an AI assistant. */
export function bundle() {
  return definePlugin({
    id: "bundle",
    name: "Copy debug bundle",
    label: "Copy debug bundle",
    description:
      "Copy page, viewport, errors and failed requests for an AI assistant",
    icon: <ClipboardListIcon className="size-4" aria-hidden="true" />,
    pinned: false,
    async run(api) {
      try {
        await navigator.clipboard.writeText(bundleText(api));
        return "Copied";
      } catch {
        return "Copy failed";
      }
    },
    MenuSection: BundleMenuSection,
    settings: { Component: BundleSettings, keywords: ["debug bundle", "ai", "cursor", "claude", "codex"] },
    Status: BundleStatus,
    agentTools: [
      {
        name: "devbelt_get_debug_bundle",
        description:
          "Everything needed to start debugging in one Markdown document: page, viewport, console errors, failed requests and the latest requests.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        run: (_input, api) => text(bundleText(api)),
      },
    ],
  });
}
