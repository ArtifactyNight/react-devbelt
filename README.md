<div align="center">

# 🧰 react-devbelt

**A dev toolbar for React and Next.js. Network, console, viewport, grab. One belt.**

[![npm](https://img.shields.io/npm/v/react-devbelt?style=flat-square&logo=npm&color=cb3837)](https://www.npmjs.com/package/react-devbelt)
[![downloads](https://img.shields.io/npm/dm/react-devbelt?style=flat-square&color=blue)](https://www.npmjs.com/package/react-devbelt)
[![React](https://img.shields.io/badge/React-19+-61dafb?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Next.js](https://img.shields.io/badge/Next.js-ready-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-typed-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![dev only](https://img.shields.io/badge/production-0%20bytes-brightgreen?style=flat-square)](#-security)
[![license](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)](#license)
[![status](https://img.shields.io/badge/status-0.x-orange?style=flat-square)](#)

</div>

It floats over your app, inside a shadow root with its own stylesheet, so your CSS stays untouched. Dev-only: production builds contain none of it.

<div align="center">

<img src="https://raw.githubusercontent.com/ArtifactyNight/react-devbelt/main/docs/images/network.png" alt="The Belt over a page, with the Network window open showing requests" width="900">

</div>

<table>
  <tr>
    <td width="50%"><img src="https://raw.githubusercontent.com/ArtifactyNight/react-devbelt/main/docs/images/console.png" alt="The Console window listing an error and a warning"></td>
    <td width="50%"><img src="https://raw.githubusercontent.com/ArtifactyNight/react-devbelt/main/docs/images/viewport.png" alt="The page framed as a phone with the Viewport size buttons in the Belt"></td>
  </tr>
  <tr>
    <td width="50%"><img src="https://raw.githubusercontent.com/ArtifactyNight/react-devbelt/main/docs/images/tanstack-query.png" alt="The TanStack Query window listing queries beside the detail of a failed one"></td>
    <td width="50%"><img src="https://raw.githubusercontent.com/ArtifactyNight/react-devbelt/main/docs/images/settings.png" alt="The Settings dialog with a switch to pin each tool to the Belt"></td>
  </tr>
</table>


> ⚠️ `0.x`. The plugin API (`apiVersion: 1`) is the part most likely to change before 1.0.

## ✨ What you get

- 🌐 **Network**: every `fetch` and XHR, with bodies, a list beside the detail, cURL export and replay
- 🐛 **Console**: errors, warnings and unhandled rejections, with stacks and React owner stacks; send them to an AI tool to fix
- 📱 **Viewport**: frame the page as a phone, iPad or laptop (keys `1`–`6`)
- 🎯 **Grab**: point at an element (key `G`) and copy it with its component stack and source location
- 🤖 **Debug bundle** and **Agent tools**: page state in one paste for your AI assistant, and readable by browser agents through WebMCP and `window.devbelt`
- 🧩 **Opt-in**: Storage, Breakpoint, Capture, and [TanStack Query](packages/devbelt-plugin-tanstack-query). Plugins are open, so you can add your own

## 🚀 Install

Needs React 19+.

```bash
npx react-devbelt init
```

It detects Next.js, Vite or Create React App, installs the package, wires up the toolbar, and shows every file it will touch before asking. `npx react-devbelt add` adds or removes opt-in tools later, TanStack Query included, and `npx react-devbelt upgrade` updates it.

Prefer a coding agent or manual setup? See the [guide](docs/guide.md#-install).

### ▲ Next.js (16.3+)

```ts
// next.config.ts
import { withDevBelt } from "react-devbelt/next";
export default withDevBelt({ /* your config */ });
```

```tsx
// app/layout.tsx, inside <body> after {children}
import { DevBelt } from "react-devbelt";
<DevBelt />
```

On Next 15 or earlier, skip `withDevBelt` and add `import "react-devbelt/install";` to `instrumentation-client.ts`.

### ⚛️ Vite, CRA and other React apps

```tsx
// src/main.tsx
import "react-devbelt/install"; // first, so early requests and errors are caught
import { DevBelt } from "react-devbelt";

// render next to your app:
<DevBelt />
```

`<DevBelt />` renders nothing on the server and in production. A production bundle drops its code entirely.

## 🎛️ Choosing and configuring plugins

You get Viewport, Grab, Network, Console, Display and Copy debug bundle by default. Add the opt-in ones by name:

```tsx
import { DevBelt } from "react-devbelt";
import { defaultPlugins, storage, breakpoint, capture } from "react-devbelt/plugins";

const plugins = [...defaultPlugins(), storage(), breakpoint(), capture()]; // build once, at module level

<DevBelt plugins={plugins} />;
```

Options for each plugin, `<DevBelt>` props and AI tools are in the [guide](docs/guide.md). To write your own, see [docs/plugins.md](docs/plugins.md).

## 🔒 Security

The toolbar reads request and response **bodies** and console output. Header credentials are masked; bodies are not. Console output has recognised secrets Redacted. Don't expose it on shared or demo environments.

Agent tools are read-only unless you set `agent: { write: true }` on a plugin. Values whose key looks secret (`token`, `password`, `auth`, `jwt`, `key`…) are redacted everywhere.

## License

MIT. Bundles ui-sdk (Apache-2.0); see `NOTICE`.
