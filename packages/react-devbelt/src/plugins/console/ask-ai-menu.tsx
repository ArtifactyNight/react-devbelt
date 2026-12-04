"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { SparklesIcon } from "lucide-react";

import { iconButtonClass } from "../../ui/primitives/styles";
import { useToolbar } from "../../ui/toolbar/context";
import { MenuHighlight } from "../../ui/toolbar/menu-highlight";
import {
  menuContentClass,
  menuIconClass,
  menuItemClass,
} from "../../ui/toolbar/menu-styles";
import { AiToolIcon, createFlash, handOff } from "../ai-handoff";
import { formatConsoleFixPrompt, type ConsoleEntry } from "./log";

const flash = createFlash();

/** What the last "open in" did, for a few seconds. */
export function AskAiStatus() {
  const line = flash.use();
  return (
    <span role="status" className="text-fg-secondary">
      {line}
    </span>
  );
}

/** Opens an AI tool with a prompt to fix these entries. */
export function AskAiMenu({
  label,
  entries,
}: {
  label: string;
  entries: ConsoleEntry[];
}) {
  const { aiTools } = useToolbar();
  if (aiTools.length === 0) return null;
  return (
    <Menu>
      <MenuTrigger
        aria-label={label}
        title={label}
        disabled={entries.length === 0}
        className={`${iconButtonClass} disabled:opacity-40`}
      >
        <SparklesIcon className="size-3.5" aria-hidden="true" />
      </MenuTrigger>
      <MenuContent
        aria-label={label}
        data-react-grab-ignore
        className={menuContentClass}
      >
        <MenuHighlight />
        {aiTools.map((tool) => (
          <MenuItem
            key={tool.id}
            value={tool.id}
            className={menuItemClass}
            onSelect={() => {
              void handOff(tool, formatConsoleFixPrompt(entries)).then(
                ({ line }) => flash.show(line),
              );
            }}
          >
            <AiToolIcon id={tool.id} className={menuIconClass} />
            Fix in {tool.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
