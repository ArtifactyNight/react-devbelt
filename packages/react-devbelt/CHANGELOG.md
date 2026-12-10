# react-devbelt

## 0.9.0

### Minor Changes

- 87fc149: The Network and TanStack Query lists light the row under the pointer and the selected row with
  fills that glide from row to row, like the Toolbar's menus, instead of switching instantly.
  `ListHighlight` is exported from `react-devbelt/ui` so Package plugins can do the same.
- f16decf: A new built-in Plugin, Open in editor (key `O`), opens the source of the element you click in your
  editor, at the line that renders it:

  - The dev server opens the file (Vite and Next.js need no setup). Without one, pick VS Code,
    Cursor, Zed or WebStorm in its options and pass `openInEditor({ projectRoot })`.
  - Elements from `node_modules` open where your own code renders them.

  Grab now only copies, and its Item has a copy icon. Its "Copy and open in" AI tool choice is gone.

### Patch Changes

- 1c2b582: The About row in Settings shows an arrow on hover and focus, so it reads as a link to GitHub.
- bbe1587: Windows grow in from the docked edge when they open and fade out when they close, and a
  Window shown as a popover slides back toward the Toolbar instead of following its item when
  the Toolbar folds up. Moving the Toolbar to another edge and folding it use the same spring
  timings as the rest of the Belt.

## 0.8.0

### Minor Changes

- 0067333: Add `npx react-devbelt add` and `remove` to change the opt-in Plugins after `init`. `add` with no names opens a picker with the Plugins already in the Plugin list ticked; unticking one removes it. TanStack Query is offered when the app depends on `@tanstack/react-query`: the CLI installs `devbelt-plugin-tanstack-query`, finds the app's `QueryClient` and passes it to the Plugin. `init` offers TanStack Query too, and rerunning it with new picks now edits an existing `devbelt.tsx` instead of asking you to.

## 0.7.0

### Minor Changes

- 47a6595: The Console Plugin has a new terminal icon and more help for AI assistants:

  - Send one message, or the listed ones, to an AI tool with a prompt to fix them.
  - Messages show the React owner stack where React can tell.
  - Secrets in console output (JWTs, `Bearer` credentials, values assigned to a secret-looking name)
    are Redacted.
  - The `devbelt_get_console` Agent tool filters by `id`, `search` and `since`.

- 47a6595: The toolbar now docks to any edge of the window and turns vertical on the left and right. Drag it
  by the collapse chevron, which sits at its end; the separate drag handle and chip are gone.
  Collapsed, it folds to a small pill. Alt+arrows move it, and Reset layout puts it
  back. A position saved by an earlier version is not carried over.
- 47a6595: The Network Window now shows the request list beside the detail. The detail follows the newest
  request until you pick one, and the selected row has a solid background. The waterfall column is
  gone.
- 47a6595: New colours: softer neutral surfaces and text, quieter hover and border steps, a neutral focus ring,
  and blue in place of sky for accents. Token names are unchanged, plus `surface-sidebar`.
- 47a6595: **More tools** opens a Settings window in place of a dropdown: panes down the side with a search,
  the version in the sidebar (a link to the repository), General (panel mode, collapse, hide, Reset layout), Tools (open, run and pin) and a pane per plugin
  with options. The plugin API gains `settings: { Component, keywords }`, `useToolbar().closeSettings()`,
  and `SettingsGroup`, `SettingsRow`, `SettingsAction`, `SettingsSwitch` and `SettingsChoices` in
  `react-devbelt/ui`. A plugin with only a `MenuSection` offers it as an Options menu in its pane.
- 47a6595: Switching the Viewport now animates the device Frame. The framed page is resized for real along
  the way, so you can watch its breakpoints change. Reduced motion switches at once.

### Patch Changes

- 47a6595: The toolbar appears about 300ms sooner after a page load: its code is fetched as soon as the app
  imports `<DevBelt />`, and it no longer waits behind a Suspense fallback.
- 47a6595: Stop small layout jumps: toolbar badges and filter counts keep their width as numbers grow, and
  panel content no longer moves sideways when a scrollbar appears.
- 47a6595: Keep long data readable: a Window comes back on screen after the browser shrinks or rotates, a long
  storage key wraps in the detail view, storage rows line up and list keys in order, and the TanStack
  Query table no longer breaks short values across lines.
- 47a6595: A scrolled menu now fades into its own dark surface at the edges instead of showing the page through.
- 47a6595: Feel native on a phone: no tap flash or tap delay, long press no longer selects button labels, fields
  do not zoom the page on iOS, and scrolling past the end of a panel leaves the page still.
- 47a6595: Buttons and other controls no longer draw a focus ring; only text fields do.
- 47a6595: Switching the Viewport no longer flashes the device name and size in the middle of the page.

## 0.6.0

### Minor Changes

- 64d2708: Console and Network logs now start empty after a page reload. Turn on **Preserve log** in either Window to keep that log across reloads.

### Patch Changes

- 2bbe83e: Grab no longer copies recent console errors and failed requests by default. Turn on **Grab includes errors** in the Display Window to include them.

## 0.5.1

### Patch Changes

- e612df3: Harden the Network, Console and Storage tools against long or odd data. Long request paths and storage keys are cut in the middle so their differing ends stay visible, the replay confirmation wraps long paths, the Console repeat count and long durations no longer overflow, an empty Console message shows "(empty)", "1 request" is singular, and the Storage list shows the first 200 entries with a note.
- e612df3: Grab now names the page path (with query and hash) in the header of what it copies, so an assistant knows which route the element came from. A framed page reports its own path.
- e612df3: Render the Belt in the browser's top layer, so it stays above page content whatever z-index the page uses. Browsers without the Popover API keep the previous stacking.

## 0.5.0

### Minor Changes

- f51efc9: Restyle the Toolbar as a frosted-glass pill and make it usable on a phone. The Toolbar and its chip are translucent with a blurred backdrop, a hairline ring and a soft shadow, and Items shrink slightly while pressed. On narrow screens the Toolbar stays inside the viewport and scrolls sideways if it must, clears the home indicator, hides the drag handle, and the Viewport buttons show icons instead of labels. A Window is never wider or taller than the screen, whatever minimum size its Plugin asks for.

## 0.4.1

### Patch Changes

- 7f12153: Fix the network plugin breaking `fetch` calls that pass a `Request` or a stream body (as oRPC and similar clients do), which made queries fail and retry.

## 0.4.0

### Minor Changes

- 988007d: Grab: arrow keys move the highlight to the parent, a child or a sibling, and Enter copies it. The hover box glides between elements and the click pops and fades. In a device frame, hit testing now looks into shadow roots and skips invisible or page-covering transparent layers.

## 0.3.0

### Minor Changes

- a4da48f: Add `npx react-devbelt upgrade`: updates react-devbelt and the TanStack Query Package plugin to their latest versions with the project's package manager, warns when a release may break or needs a newer peer, and asks first.

## 0.2.0

### Minor Changes

- c95f85b: Open in an AI tool. More tools has "Open debug bundle in" and "After grabbing" (copy and also open in Cursor, Claude Code or Codex through its deep link). The prompt is filled in, not sent; one over 5,000 characters is copied instead. Add or drop tools with the `aiTools` prop, `useToolbar().aiTools` and `openInAiTool` from `react-devbelt/core`.
- f1e0bc4: `capture()` hides the toolbar, its windows, popovers and the size HUD while the screen is recorded, so none of it is in the video, and shows them again when the recording ends. Turn it off with `capture({ hideWhileRecording: false })` or, per person, with "Hide toolbar while recording" in More tools. The toolbar API gains `setHidden()` and `isHidden()`.
- 66ae4d9: Add the opt-in `capture()` plugin: a camera that copies a screenshot of the page (or the device Frame's page) without the toolbar, a crop button to drag out a region to copy, More tools items to save a screenshot or a full-page one, and a record button that saves a screen recording through the browser's screen sharing. Screenshots are rendered with modern-screenshot, loaded on first use.
- adf20c1: Add `npx react-devbelt init`: detects Next.js, Vite or another React setup and the package manager, installs react-devbelt and wires the toolbar into the config, layout or entry file. It offers the opt-in Plugins (Storage, Breakpoint, Capture) in a picker, or through `--plugins`.
- 5871c3c: Right-click (or long-press) a pinned tool for its own options and "Unpin from toolbar". Buttons on the toolbar show the pointer cursor.
- 7919014: Text that changes on the toolbar (request and error counts, the breakpoint and frame size readouts, "Copied" and other confirmations, the recording timer) morphs between values with Torph. Plugins can use `MorphText` from `react-devbelt/ui`.
- 54f92a4: The Network search box now matches request and response headers and bodies, not just the method, URL and status.
- a0fb5a6: Add a panel mode: tools open as a floating window (default) or as a popover on their toolbar item. Set the default with `<DevBelt panelMode="popover" />`; people can change it in More tools and the choice is remembered. Grab now picks elements inside the viewport frame instead of the page behind it.
- 2db112d: Add `Ctrl/⌘ + .` to collapse the toolbar and `Ctrl/⌘ + /` to hide everything (and show it again), also from the framed page and from a text field, and list them in More tools and on the chip's tooltip. A line now separates every two tools on the toolbar.

### Patch Changes

- 2db112d: One hover highlight glides between the toolbar's buttons, and another between a menu's rows (keyboard and pointer alike), instead of each item lighting up on its own.
- 26f2490: Toolbar motion uses Fluid Functionalism's three spring tiers instead of one hand-tuned spring. The viewport pill and the language switch pill glide as shared-layout transforms, switch thumbs spring, the collapsed chip moves with `y` instead of `bottom`, and the OS reduced-motion setting now drops movement but keeps fades.
- 72b3ab4: Bigger click targets: toolbar buttons get a 40px-tall target, window header buttons and switches are easier to hit, the Storage panel's text buttons, the Console rows and the TanStack Query filter fields are at least 24px tall, and the window's resize corner and Grab's numbered markers are 24px.
- 359cb5c: The Network request detail shows the status reason next to the code, for example "404 Not Found".
- f5aa798: Scrolling areas in the toolbar (panels, dialogs, the More tools menu) fade out toward any edge that has more content to scroll.
- bef8079: Scrolling areas in the toolbar (windows, panels, the More tools menu) get a slim, rounded scrollbar that matches the dark theme.
- ee7ea73: Windows are easier to move and resize: the whole title is a drag handle, and the resize edges and corner have larger hit areas.

## 0.1.0

### Minor Changes

- d80996a: Agent tools can now return a failed result: `ToolResult` has an optional `isError` flag and `react-devbelt/core` exports `errorResult(text)`.
- d80996a: Plugins can mark Agent tools with `writes: true`; those stay off for browser agents until the app sets `agent: { write: true }` on the Plugin. Agent tool results are now marked as untrusted page content.
- b0320a8: The `breakpoint()` readout uses the Frame's real width, including a custom size and rotation. `base` names the range below the smallest breakpoint, and `outline` starts the outline on. Unpinning hides the readout and the outline toggle together, and the outline stops.
- d80996a: Add the opt-in `breakpoint()` plugin: shows the current breakpoint and width (e.g. `md · 812px`) in the toolbar and the debug bundle, using Tailwind v4's breakpoints or your own, and reports the Frame's width when it is active.
- d80996a: Add an outline-all-elements toggle to the `breakpoint()` plugin: it outlines every element on the page, and in the Frame when one is active, to make layout boxes visible. The toolbar and its windows are never outlined, and turning it off removes it completely.
- e033c67: First release: pluggable dev toolbar for React 19+ and Next.js with Network (fetch and XHR), Console, Viewport, Grab, Display and debug-bundle plugins, a shadow-root UI, WebMCP agent tools and a plugin API.
- d80996a: Add a Redaction helper (`isRedacted`, `redact`) that hides secret values by key while keeping their name and length; the default pattern is configurable.
- 77c10fd: Remove the opt-in `switcher()` plugin. Choosing a user, tenant, role or flag set needs each app to define what switching means, so it is not part of the Belt.
- d80996a: The `storage()` plugin can now edit a value, delete an entry and clear a store (localStorage, sessionStorage and readable cookies) from its Window. Redacted values can be replaced or deleted without being shown, and clearing keeps `devbelt:*` keys. The matching Agent tools (`devbelt_set_storage_item`, `devbelt_delete_storage_item`, `devbelt_clear_storage`) are write tools: they are off until `agent: { write: true }` is set on the plugin.
- a0b7747: The Storage Window updates when the page or a framed page writes storage, remembers the last-used tab, and notes that editing or clearing a cookie does not affect one on another path.
- d80996a: Add an opt-in `storage()` plugin: a read-only Window over localStorage, sessionStorage and readable cookies, with a read Agent tool and a Debug bundle section. Secret values are Redacted, its own `devbelt:*` keys are hidden, and the bundle carries key names and sizes unless `includeValuesInBundle` is set.
- 734db1e: The Storage Window has a tab per enabled store, a filter, a detail view and an add-entry control. `stores` chooses which stores the Window, Agent tools and Debug bundle include. Long values are shortened in the list and in the detail until expanded. Redacted values stay hidden until revealed.

### Patch Changes

- d80996a: Breakpoint: invalid breakpoints (non-positive or unparseable widths, duplicate names) now throw when the Plugin is created, with the entry named. New read-only Agent tool `devbelt_get_breakpoint`, a `base` option to name the range below the smallest breakpoint, a Debug line that notes when the width is the Frame's, and the outline setting now survives a reload.
- b9189a4: Animate the toolbar collapse, the viewport pill, and the viewport label with Motion springs.
- d80996a: Storage: a Redacted value can be revealed one row at a time (hidden again when the Window closes), Clear asks for confirmation, a blocked store shows an unavailable state instead of an empty list, and the read Agent tool takes `store`, `prefix` and `limit` (default 50, maximum 100). Writing Agent tools are annotated as not read-only.
