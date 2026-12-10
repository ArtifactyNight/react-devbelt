"use client";

import { useSyncExternalStore } from "react";
import {
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
} from "@ui-sdk/react/menu";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { Toggle } from "@ui-sdk/react/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import { CheckIcon, CodeXmlIcon } from "lucide-react";
import { copyContent, type ReactGrabElementContext } from "react-grab/primitives";

import { readString, writeString } from "../../core/storage";
import { definePlugin } from "../../plugin-api";
import { MorphText } from "../../ui/primitives/morph-text";
import { kbdClass, toolbarItemClass, tooltipClass } from "../../ui/primitives/styles";
import { SettingsChoices } from "../../ui/settings/parts";
import { usePopupSide, useVerticalDock } from "../../ui/toolbar/dock-edge";
import {
  menuIndicatorClass,
  menuItemClass,
  menuLabelClass,
} from "../../ui/toolbar/menu-styles";
import { DevGrabPicker, type GrabOutcome, type OpenOutcome } from "../grab/dev-grab-picker";
import {
  forwardToggle,
  listenForToggles,
  setPicking,
  showResult,
  usePickState,
} from "../grab/store";
import {
  describeLocation,
  editors,
  openSourceFile,
  pickSourceLocation,
  scriptUrlsFromFiber,
  type EditorChoice,
} from "./open-file";

export type { EditorChoice, EditorId } from "./open-file";

const OPEN_KEY = "o";

// Which editor opens the source. `auto` lets the dev server pick.
const EDITOR_KEY = "editor";
const editorChoices: readonly EditorChoice[] = ["auto", ...editors.map((e) => e.id)];
let editorChoice: EditorChoice | null = null;
const editorListeners = new Set<() => void>();

const readEditor = (fallback: EditorChoice): EditorChoice => {
  if (editorChoice) return editorChoice;
  const saved = readString(EDITOR_KEY) as EditorChoice | null;
  return saved && editorChoices.includes(saved) ? saved : fallback;
};

const setEditor = (next: EditorChoice) => {
  editorChoice = next;
  writeString(EDITOR_KEY, next);
  for (const listener of editorListeners) listener();
};

const useEditor = (fallback: EditorChoice) =>
  useSyncExternalStore(
    (listener) => {
      editorListeners.add(listener);
      return () => {
        editorListeners.delete(listener);
      };
    },
    () => readEditor(fallback),
    () => fallback,
  );

const editorOptions = [
  { value: "auto", label: "Auto (dev server)" },
  ...editors.map(({ id, label }) => ({ value: id, label })),
];

/** Turns the picker on or off from anywhere. */
export function setOpening(active: boolean) {
  setPicking(active ? "open" : null);
}

// The line the Item shows after a pick: "Opened Card.tsx:18", "No source found".
let lastLine: string | null = null;

function finish(result: GrabOutcome) {
  if (result === "cancelled") return showResult("open", null);
  const line = lastLine ?? (result === "opened" ? "Opened" : "Open failed");
  lastLine = null;
  showResult("open", line);
}

/** Opens the source of a picked element, or copies its path when it can't. */
async function openPicked(
  context: ReactGrabElementContext,
  { editor, root }: { editor: EditorChoice; root?: string },
): Promise<OpenOutcome> {
  const picked = pickSourceLocation(context, scriptUrlsFromFiber(context.fiber));
  if (!picked) {
    lastLine = "No source found";
    return { ok: false, label: "No source" };
  }
  const { location } = picked;
  const where = describeLocation(location);
  const result = await openSourceFile(location, {
    editor,
    root,
    doc: context.element.ownerDocument,
  });
  if (result === "opened") {
    lastLine = `Opened ${where}`;
    return { ok: true, label: where };
  }
  // no dev server route and no projectRoot: the path is the next best thing
  const path = `${location.file}${location.line ? `:${location.line}` : ""}`;
  lastLine = copyContent(path) ? `Copied ${where} · set projectRoot` : "Open failed";
  return { ok: false, label: where };
}

function OpenItem() {
  const side = usePopupSide();
  const vertical = useVerticalDock();
  const { active, result } = usePickState();
  const line = result?.mode === "open" ? result.line : null;
  return (
    <Tooltip shortcut={OPEN_KEY}>
      <TooltipTrigger
        render={
          <Toggle
            aria-label="Open in editor"
            pressed={active === "open"}
            onPressedChange={setOpening}
          />
        }
        className={`${toolbarItemClass} data-pressed:bg-editor/20 data-pressed:[&_svg]:text-editor-fg`}
      >
        <CodeXmlIcon className="size-4" aria-hidden="true" />
        {line ? (
          <span className={vertical ? "sr-only" : "text-editor-fg"}>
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
          <CodeXmlIcon className="size-3.5 text-editor-fg" aria-hidden="true" />
          Open in editor
          <TooltipShortcut className={kbdClass} />
        </span>
        <span className="text-fg-secondary">
          Click an element to open its source file at that line
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

export type OpenInEditorOptions = {
  /**
   * The editor to open until the person picks one in this Plugin's menu.
   * Default `"auto"`: the dev server (Vite, Next.js) opens the editor it finds.
   */
  editor?: EditorChoice;
  /**
   * The app's absolute project root, e.g. `process.cwd()` passed down from
   * the server. Needed only when the dev server can't open files itself, so
   * the editor's URL scheme gets a full path.
   */
  projectRoot?: string;
};

/** Point at an element to open its source in your editor, at the line that renders it (key O). */
export function openInEditor(options: OpenInEditorOptions = {}) {
  const fallback = options.editor ?? "auto";

  function OpenOverlay() {
    const { active } = usePickState();
    const editor = useEditor(fallback);
    if (active !== "open") return null;
    return (
      <DevGrabPicker
        mode="open"
        onOpen={(context) => openPicked(context, { editor, root: options.projectRoot })}
        viewportLabel=""
        onDone={finish}
      />
    );
  }

  function EditorMenuSection() {
    const editor = useEditor(fallback);
    return (
      <MenuRadioGroup
        name="editor"
        value={editor}
        onValueChange={(next) => setEditor(next as EditorChoice)}
      >
        <MenuGroupLabel className={menuLabelClass}>Editor</MenuGroupLabel>
        {editorOptions.map((option) => (
          <MenuRadioItem key={option.value} value={option.value} className={menuItemClass}>
            <MenuItemIndicator keepMounted className={menuIndicatorClass}>
              <CheckIcon className="size-3.5" aria-hidden="true" />
            </MenuItemIndicator>
            {option.label}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    );
  }

  function EditorSettings() {
    const editor = useEditor(fallback);
    return (
      <SettingsChoices
        title="Editor"
        value={editor}
        onValueChange={(next) => setEditor(next as EditorChoice)}
        options={editorOptions}
      />
    );
  }

  return definePlugin({
    id: "open-in-editor",
    name: "Open in editor",
    icon: <CodeXmlIcon className="size-4" aria-hidden="true" />,
    install() {
      // O turns it on or off, from any frame. Plain letters never fire while someone types.
      const off = registerShortcut(OPEN_KEY, () => forwardToggle("open"));
      const stop = listenForToggles("open");
      void import("react-grab/primitives");
      return () => {
        off();
        stop();
      };
    },
    Item: OpenItem,
    Overlay: OpenOverlay,
    MenuSection: EditorMenuSection,
    settings: {
      Component: EditorSettings,
      keywords: ["editor", "open", "source", "vscode", "cursor", "zed", "webstorm", "ide"],
    },
    run: () => setOpening(true),
  });
}
