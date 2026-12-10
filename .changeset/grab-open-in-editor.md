---
"react-devbelt": minor
---

A new built-in Plugin, Open in editor (key `O`), opens the source of the element you click in your
editor, at the line that renders it:

- The dev server opens the file (Vite and Next.js need no setup). Without one, pick VS Code,
  Cursor, Zed or WebStorm in its options and pass `openInEditor({ projectRoot })`.
- Elements from `node_modules` open where your own code renders them.

Grab now only copies, and its Item has a copy icon. Its "Copy and open in" AI tool choice is gone.
