# Writing a plugin

A plugin is a plain object made with `definePlugin`. Every part is optional; add only what the tool needs. The built-in tools (`network`, `consolePlugin`, `viewport`, `grab`, `openInEditor`, `bundle`, `display`, and the opt-in `breakpoint` and `storage`) are plugins and live in `packages/react-devbelt/src/plugins/`, so they double as examples.

```tsx
"use client";
import { definePlugin } from "react-devbelt";
import { ZapIcon } from "lucide-react";

export function counter() {
  return definePlugin({
    id: "counter", // lowercase, digits, dashes
    name: "Counter",
    icon: <ZapIcon className="size-4" aria-hidden="true" />,
    window: {
      size: { width: 320, height: 240, minWidth: 240, minHeight: 160 },
      Component: () => <p>Hello from a window</p>,
    },
  });
}
```

Use it: `<DevBelt plugins={[...defaults, counter()]} />`. Build the list once at module level.

## What a plugin can provide

| Field | What it does |
| --- | --- |
| `window` | A floating, draggable, resizable window plus a toggle button in the toolbar |
| `run(api)` | An action button. A returned string flashes beside the icon (`"Copied"`) |
| `Item` | Your own toolbar item instead of the default button |
| `Badge`, `Hint` | A count in the default toggle; extra tooltip text |
| `Overlay` | Rendered over the page, e.g. a picker or a device frame |
| `settings` | `{ Component, keywords }`: the plugin's pane in Settings (More tools); lay it out with `SettingsGroup`, `SettingsRow`, `SettingsAction`, `SettingsSwitch` and `SettingsChoices` from `react-devbelt/ui`; `keywords` feed the search |
| `MenuSection` | Section in the pinned tool's right-click menu (use ui-sdk `Menu*` parts); without `settings`, the plugin's Settings pane offers it as an Options menu |
| `Status`, `ChipStatus` | Text at the end of the toolbar / in the collapsed chip |
| `install()` | Runs once per frame, including the viewport iframe. Patch globals, register shortcuts, return a cleanup |
| `agentTools` | Tools for browser agents (WebMCP) and `window.devbelt`. Mark a tool that changes state with `writes: true` |
| `agent` | Set by the app: `agent: { write: true }` turns on this plugin's writing Agent tools |
| `debugContext()` / `debugSections()` | Lines and Markdown sections for "Copy debug bundle" |
| `styles` | CSS for your own markup (see below) |
| `pinned`, `separatorAfter`, `label`, `description` | Toolbar placement and accessible names |

## Styling

The toolbar's stylesheet is compiled once and only contains the Tailwind classes the built-ins use. To style your own markup, either:

- reuse the shared class names from `react-devbelt/ui` (`toolbarItemClass`, `chipClass`, `iconButtonClass`, `tooltipClass`, `kbdClass`), or
- ship CSS in `styles`; it is injected into the shadow root next to the toolbar's.

`react-devbelt/ui` exports `MorphText` too: wrap text that changes while it is on screen (a count, a size, a status line) in `<MorphText>{value}</MorphText>` and it morphs between values with [Torph](https://torph.lochie.me), and skips the motion for people who prefer reduced motion. It also re-exports the ui-sdk parts the toolbar uses (Button, Toggle, Tooltip, Tabs, Popover, ...). Import them from there, not from `@ui-sdk/*`, so your plugin and the toolbar share one copy.

## The toolbar API

Inside any plugin component, `useToolbar()` gives you `openWindow(id)`, `closeWindow(id)`, `toggleWindow(id)`, `closeSettings()` (call it from a `settings` pane before acting on the page), `debugContext()`, `debugSections()`, `aiTools` (the AI tools the app offers; pass one to `openInAiTool` from `react-devbelt/core` to open a prompt in it), `setHidden(hidden)` / `isHidden()` (hide the toolbar, its windows and popovers, and show them again: whoever hides it shows it again), `holdEscape()` (an overlay that handles Esc calls it so the toolbar doesn't close windows underneath) and `container` / `root` (where the toolbar renders). `run(api)` and agent tools receive the same object.

## Sharing state and capturing early

Keep a plugin's state in a module-level store read with `useSyncExternalStore`. Capture that must start before the app runs (patching `fetch`, listening for errors) goes in `install()`, and `installDevBelt(plugins)` runs it early. State that should survive a reload and be shared with the viewport iframe can use `createHostStore` from `react-devbelt/core`, which lives on the top window and persists to `sessionStorage`.

## Agent tools that write

Agent tools only read by default. A tool that changes state (edits storage, applies an option, invalidates a query) must say so with `writes: true`. Writing tools are not offered to browser agents, in WebMCP or on `window.devbelt`, until the app opts in on that plugin:

```tsx
<DevBelt plugins={[...defaults, { ...counter(), agent: { write: true } }]} />
```

A plugin can also set `agent` itself when it is built, but the app decides. Tools that only change how the page is framed, like `devbelt_set_viewport`, are not gated. Everything an Agent tool returns is marked untrusted: the text starts with `[untrusted page content: ...]` and the result carries `_meta: { "devbelt/untrusted": true }`. Return page data as it is; the toolbar adds the marker, so don't add your own.

## Errors and compatibility

A plugin that throws while installing or rendering loses only its own UI; the toolbar keeps working. `definePlugin` stamps `apiVersion: 1`; a plugin built for a newer API is rejected with a clear message. Name published plugins `devbelt-plugin-*` so people can find them.

## Package plugin example: TanStack Query

`devbelt-plugin-tanstack-query` is the reference Package plugin. It depends only on the public API (`react-devbelt` and `react-devbelt/core`). `tanstackQuery(queryClient)` subscribes to the query and mutation caches in `install()`, batches changes to one redraw per frame, and contributes a Window, a Badge and Hint (failing and fetching queries), a Debug bundle section, a read Agent tool, and per-query refetch, invalidate and reset in the Window, with write Agent tools only under `agent: { write: true }`. Cache data is never put in the bundle or in agent output, and `react-devbelt/core`'s Redaction hides secret-looking values in keys.
