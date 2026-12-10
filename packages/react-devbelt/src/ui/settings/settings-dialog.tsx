"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@ui-sdk/react/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";
import { Menu, MenuContent, MenuTrigger } from "@ui-sdk/react/menu";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import {
  AppWindowIcon,
  ArrowUpRightIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  SearchIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react";

import { version } from "../../../package.json";
import type { DevBeltPlugin } from "../../plugin-api";
import { chipClass, iconButtonClass, kbdClass } from "../primitives/styles";
import { MenuHighlight } from "../toolbar/menu-highlight";
import { menuContentClass, menuIconClass } from "../toolbar/menu-styles";
import { PluginBoundary } from "../toolbar/plugin-boundary";
import { collapseLabel, hideLabel } from "../toolbar/toolbar-shortcuts";
import type { PanelMode } from "../toolbar/use-dev-layout";
import { SettingsAction, SettingsChoices, SettingsGroup, SettingsRow, SettingsSwitch } from "./parts";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plugins: readonly DevBeltPlugin[];
  isPinned: (plugin: DevBeltPlugin) => boolean;
  mode: PanelMode;
  onMode: (mode: PanelMode) => void;
  onRun: (plugin: DevBeltPlugin) => void;
  onPin: (id: string, pinned: boolean) => void;
  onReset: () => void;
  onCollapse: () => void;
  onHide: () => void;
};

type Pane = { id: string; title: string; icon: ReactNode; words: string; body: () => ReactNode };

const REPOSITORY = "https://github.com/ArtifactyNight/react-devbelt";

const tileClass =
  "inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-pressed text-fg [&_svg]:size-3";

const matches = (words: string, query: string) => words.toLowerCase().includes(query);

const wordsOf = (plugin: DevBeltPlugin) =>
  [plugin.name, plugin.window?.title, plugin.label, plugin.description].filter(Boolean).join(" ");

/**
 * Everything the toolbar can do, pinned or not, laid out like a system settings window: panes
 * down the side with a search over them. Each plugin with options gets a pane of its own.
 */
export function SettingsDialog({ open, onOpenChange, ...props }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent
        data-react-grab-ignore
        data-devbelt-settings
        className="fixed inset-0 m-auto flex h-[min(460px,calc(100dvh-2rem))] max-h-none w-[min(660px,calc(100vw-1rem))] max-w-none flex-col overflow-hidden rounded-[14px] border border-line bg-surface p-0 text-xs text-fg shadow-2xl transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] backdrop:bg-scrim data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:scale-[0.97] data-starting-style:opacity-0 motion-reduce:transition-none"
      >
        <Panes {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// mounted only while open, so each opening starts on Tools with an empty search
function Panes(props: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const { plugins, onClose } = props;
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState("tools");
  const query = search.trim().toLowerCase();

  const panes: Pane[] = [
    {
      id: "general",
      title: "General",
      icon: <SettingsIcon aria-hidden="true" />,
      words: "general toolbar open tools as window popover collapse hide reset layout",
      body: () => <General {...props} />,
    },
    {
      id: "tools",
      title: "Tools",
      icon: <LayoutGridIcon aria-hidden="true" />,
      words: `tools pin pinned run open ${plugins.map(wordsOf).join(" ")}`,
      body: () => <Tools {...props} query={query} />,
    },
    ...plugins
      .filter((plugin) => plugin.settings || plugin.MenuSection)
      .map((plugin) => ({
        id: `plugin:${plugin.id}`,
        title: plugin.name,
        icon: plugin.icon,
        words: `${wordsOf(plugin)} ${plugin.settings?.keywords?.join(" ") ?? ""}`,
        body: () => <PluginPane plugin={plugin} />,
      })),
  ];
  const found = panes.filter((pane) => matches(pane.words, query));
  const current = found.find((pane) => pane.id === chosen) ?? found[0];

  return (
    <Tabs
      orientation="vertical"
      value={current?.id ?? ""}
      onValueChange={(next) => {
        if (next !== null) setChosen(next);
      }}
      className="flex min-h-0 flex-1"
    >
      <div className="flex w-52 shrink-0 flex-col gap-2 border-e border-line bg-surface-sidebar p-2 max-sm:w-32">
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute start-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-icon"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search settings"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-7 w-full rounded-[10px] border border-line-strong bg-hover ps-7 pe-2 text-xs text-fg placeholder:text-fg-tertiary focus-visible:outline-2 focus-visible:outline-focus"
          />
        </div>
        <TabsList
          aria-label="Settings"
          className="flex min-h-0 flex-1 scrollbar-slim flex-col gap-0.5 overflow-y-auto"
        >
          {found.map((pane) => (
            <TabsTab
              key={pane.id}
              value={pane.id}
              className="flex shrink-0 items-center gap-2 rounded-[10px] px-2 py-1.5 text-start hover:bg-hover focus-visible:outline-none data-selected:bg-pressed"
            >
              <span className={tileClass} aria-hidden="true">
                {pane.icon}
              </span>
              <span className="min-w-0 truncate">{pane.title}</span>
            </TabsTab>
          ))}
        </TabsList>
        <About />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-1">
          <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold">
            {current?.title ?? "Settings"}
          </DialogTitle>
          <DialogClose aria-label="Close settings" className={iconButtonClass} onClick={onClose}>
            <XIcon className="size-3.5" aria-hidden="true" />
          </DialogClose>
        </header>
        {current ? (
          <TabsPanel
            key={current.id}
            value={current.id}
            className="min-h-0 flex-1 scrollbar-slim scroll-fade space-y-4 overflow-auto px-4 pt-2 pb-4 [scrollbar-gutter:stable]"
          >
            {current.body()}
          </TabsPanel>
        ) : (
          <p role="status" className="px-4 pt-2 text-fg-tertiary">
            No settings match “{search.trim()}”
          </p>
        )}
      </div>
    </Tabs>
  );
}

function About() {
  return (
    <footer className="shrink-0 border-t border-line pt-1 text-[11px] text-fg-tertiary">
      <a
        href={REPOSITORY}
        target="_blank"
        rel="noreferrer"
        className="group flex items-center gap-2 rounded-[10px] px-2 py-1.5 transition-colors duration-150 ease-out hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate font-medium text-fg-secondary transition-colors duration-150 ease-out group-hover:text-fg group-focus-visible:text-fg">
              react-devbelt
            </span>{" "}
            <span className="shrink-0 tabular-nums">v{version}</span>
          </span>{" "}
          <span className="flex items-center gap-1">
            Made in
            {/* drawn, not the emoji: Windows shows flag emoji as two letters */}
            <svg
              viewBox="0 0 9 6"
              className="h-2 w-3 shrink-0 overflow-hidden rounded-[1.5px] outline outline-1 -outline-offset-1 outline-line-strong"
              aria-hidden="true"
            >
              <path className="fill-flag-red" d="M0 0h9v6H0z" />
              <path className="fill-flag-white" d="M0 1h9v4H0z" />
              <path className="fill-flag-blue" d="M0 2h9v2H0z" />
            </svg>
            Thailand
          </span>
        </span>
        {/* only on hover or focus: says the row is a link and that it leaves the toolbar */}
        <ArrowUpRightIcon
          className="size-3.5 shrink-0 -translate-x-0.5 translate-y-0.5 opacity-0 transition-[opacity,translate] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-0 group-hover:opacity-100 group-focus-visible:translate-0 group-focus-visible:opacity-100 motion-reduce:translate-0"
          aria-hidden="true"
        />
        <span className="sr-only">(opens on GitHub)</span>
      </a>
    </footer>
  );
}

function General({
  mode,
  onMode,
  onReset,
  onCollapse,
  onHide,
  onClose,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  return (
    <>
      <SettingsChoices
        title="Open tools as"
        value={mode}
        onValueChange={(value) => onMode(value as PanelMode)}
        options={[
          {
            value: "window",
            label: "Window",
            hint: "Floats over the page. Several at once.",
            icon: <AppWindowIcon className={menuIconClass} aria-hidden="true" />,
          },
          {
            value: "popover",
            label: "Popover",
            hint: "Opens on the tool. One at a time.",
            icon: <MessageSquareIcon className={menuIconClass} aria-hidden="true" />,
          },
        ]}
      />
      <SettingsGroup title="Toolbar">
        <SettingsAction
          label="Collapse toolbar"
          trailing={<kbd className={kbdClass}>{collapseLabel()}</kbd>}
          onClick={() => {
            onClose();
            onCollapse();
          }}
        />
        <SettingsAction
          label="Hide toolbar"
          trailing={<kbd className={kbdClass}>{hideLabel()}</kbd>}
          onClick={() => {
            onClose();
            onHide();
          }}
        />
        <SettingsAction
          label="Reset layout"
          hint="Pinned tools, windows and the toolbar's place"
          onClick={() => {
            onClose();
            onReset();
          }}
        />
      </SettingsGroup>
    </>
  );
}

function Tools({
  plugins,
  isPinned,
  onPin,
  onRun,
  onClose,
  query,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void; query: string }) {
  const hits = plugins.filter((plugin) => matches(wordsOf(plugin), query));
  return (
    <SettingsGroup title="Switch on to pin to the toolbar">
      {(hits.length > 0 ? hits : plugins).map((plugin) => {
        const title = plugin.window?.title ?? plugin.name;
        return (
          <SettingsRow
            key={plugin.id}
            icon={
              <span className={tileClass} aria-hidden="true">
                {plugin.icon}
              </span>
            }
            label={plugin.name}
            hint={plugin.description}
          >
            {plugin.window || plugin.run ? (
              <Button
                aria-label={`${plugin.window ? "Open" : "Run"} ${title}`}
                className={chipClass}
                onClick={() => {
                  onClose();
                  onRun(plugin);
                }}
              >
                {plugin.window ? "Open" : "Run"}
              </Button>
            ) : null}
            <SettingsSwitch
              label={`Pin ${plugin.name}`}
              checked={isPinned(plugin)}
              onCheckedChange={(checked) => onPin(plugin.id, checked)}
            />
          </SettingsRow>
        );
      })}
    </SettingsGroup>
  );
}

/** A plugin's own pane. One with only a `MenuSection` offers it as a menu. */
function PluginPane({ plugin }: { plugin: DevBeltPlugin }) {
  const Own = plugin.settings?.Component;
  const Section = plugin.MenuSection;
  return (
    <PluginBoundary plugin={plugin.id}>
      {Own ? (
        <Own />
      ) : Section ? (
        <SettingsGroup>
          <SettingsRow label={`${plugin.name} options`}>
            <Menu>
              <MenuTrigger className={chipClass} aria-label={`${plugin.name} options`}>
                Options
              </MenuTrigger>
              <MenuContent data-react-grab-ignore className={menuContentClass}>
                <MenuHighlight />
                <Section />
              </MenuContent>
            </Menu>
          </SettingsRow>
        </SettingsGroup>
      ) : null}
    </PluginBoundary>
  );
}
