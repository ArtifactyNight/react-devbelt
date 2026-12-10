---
"react-devbelt": minor
---

Add `npx react-devbelt add` and `remove` to change the opt-in Plugins after `init`. `add` with no names opens a picker with the Plugins already in the Plugin list ticked; unticking one removes it. TanStack Query is offered when the app depends on `@tanstack/react-query`: the CLI installs `devbelt-plugin-tanstack-query`, finds the app's `QueryClient` and passes it to the Plugin. `init` offers TanStack Query too, and rerunning it with new picks now edits an existing `devbelt.tsx` instead of asking you to.
