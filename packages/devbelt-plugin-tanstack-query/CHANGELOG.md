# devbelt-plugin-tanstack-query

## 0.2.2

### Patch Changes

- 87fc149: The Network and TanStack Query lists light the row under the pointer and the selected row with
  fills that glide from row to row, like the Toolbar's menus, instead of switching instantly.
  `ListHighlight` is exported from `react-devbelt/ui` so Package plugins can do the same.
- Updated dependencies [87fc149]
- Updated dependencies [f16decf]
- Updated dependencies [1c2b582]
- Updated dependencies [bbe1587]
  - react-devbelt@0.9.0

## 0.2.1

### Patch Changes

- Updated dependencies [0067333]
  - react-devbelt@0.8.0

## 0.2.0

### Minor Changes

- 68ccc68: The TanStack Query Window now shows the list beside the detail of the selected entry. Status counts
  filter the list, fresh queries show a bar that drains as they go stale, and Refetch, Invalidate and
  Reset moved to the detail.

### Patch Changes

- 47a6595: Keep long data readable: a Window comes back on screen after the browser shrinks or rotates, a long
  storage key wraps in the detail view, storage rows line up and list keys in order, and the TanStack
  Query table no longer breaks short values across lines.
- 47a6595: Feel native on a phone: no tap flash or tap delay, long press no longer selects button labels, fields
  do not zoom the page on iOS, and scrolling past the end of a panel leaves the page still.
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
- Updated dependencies [47a6595]
  - react-devbelt@0.7.0

## 0.1.5

### Patch Changes

- Updated dependencies [2bbe83e]
- Updated dependencies [64d2708]
  - react-devbelt@0.6.0

## 0.1.4

### Patch Changes

- Updated dependencies [f51efc9]
  - react-devbelt@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [988007d]
  - react-devbelt@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [a4da48f]
  - react-devbelt@0.3.0

## 0.1.1

### Patch Changes

- 72b3ab4: Bigger click targets: toolbar buttons get a 40px-tall target, window header buttons and switches are easier to hit, the Storage panel's text buttons, the Console rows and the TanStack Query filter fields are at least 24px tall, and the window's resize corner and Grab's numbered markers are 24px.
- 7919014: Text that changes on the toolbar (request and error counts, the breakpoint and frame size readouts, "Copied" and other confirmations, the recording timer) morphs between values with Torph. Plugins can use `MorphText` from `react-devbelt/ui`.
- bef8079: Scrolling areas in the toolbar (windows, panels, the More tools menu) get a slim, rounded scrollbar that matches the dark theme.
- 9979ad3: Show the TanStack Query logo on the toolbar item, which was blank.
- Updated dependencies [c95f85b]
- Updated dependencies [f1e0bc4]
- Updated dependencies [66ae4d9]
- Updated dependencies [2db112d]
- Updated dependencies [26f2490]
- Updated dependencies [72b3ab4]
- Updated dependencies [adf20c1]
- Updated dependencies [5871c3c]
- Updated dependencies [7919014]
- Updated dependencies [54f92a4]
- Updated dependencies [359cb5c]
- Updated dependencies [a0fb5a6]
- Updated dependencies [f5aa798]
- Updated dependencies [bef8079]
- Updated dependencies [2db112d]
- Updated dependencies [ee7ea73]
  - react-devbelt@0.2.0

## 0.1.0

### Minor Changes

- d80996a: Each query row in the TanStack Query Window now has Refetch, Invalidate and Reset buttons. The matching Agent tools (`devbelt_refetch_tanstack_query`, `devbelt_invalidate_tanstack_query`, `devbelt_reset_tanstack_query`) take a query key as shown in the Window and are write tools: they do not exist unless `agent: { write: true }` is set.
- b9457e6: The TanStack Query Window can filter the active tab by text and status. Selecting a row shows its full key, data (or mutation variables) in the JSON view, shortened until expanded, and the error with its stack. Failed rows are marked, mutation variables are summarised, and two queries that print as the same key are flagged. Creating two plugins with the same id throws.
- d80996a: New Package plugin `devbelt-plugin-tanstack-query`: `tanstackQuery(queryClient)` for TanStack Query v5. This first release is an empty scaffold that loads without errors; the queries window and actions follow.
- d80996a: `tanstackQuery(queryClient)` now shows a read-only Window of queries and mutations (key, status, fetch count, error) that updates live, a Badge counting failing queries, a Debug bundle section for failed and pending queries, and a read Agent tool. Cache data is never included in the bundle or agent output, and secret-looking values in keys are Redacted.

### Patch Changes

- d80996a: Error messages and bare string key parts (`["auth", "Bearer x"]`) are now Redacted in the Window, Debug bundle and Agent tool output. Redacted key parts carry a short fingerprint so two secrets stay distinguishable, and an Agent action on an ambiguous key refuses. The write Agent tools now work with `{ ...tanstackQuery(client), agent: { write: true } }` as well as the factory option, and an unmatched key returns an error result. Mutations without a key no longer print a placeholder, and the version check names TanStack Query v5.
- d80996a: The TanStack Query Window and Badge now use the Plugin's own `styles` and the shared `react-devbelt/ui` classes, so they no longer rely on Tailwind classes missing from the compiled stylesheet or on hardcoded colours.
- Updated dependencies [d80996a]
- Updated dependencies [d80996a]
- Updated dependencies [b0320a8]
- Updated dependencies [d80996a]
- Updated dependencies [d80996a]
- Updated dependencies [d80996a]
- Updated dependencies [e033c67]
- Updated dependencies [b9189a4]
- Updated dependencies [d80996a]
- Updated dependencies [77c10fd]
- Updated dependencies [d80996a]
- Updated dependencies [a0b7747]
- Updated dependencies [d80996a]
- Updated dependencies [d80996a]
- Updated dependencies [734db1e]
  - react-devbelt@0.1.0
