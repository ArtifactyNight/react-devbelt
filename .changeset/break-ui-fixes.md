---
"react-devbelt": patch
---

Harden the Network, Console and Storage tools against long or odd data. Long request paths and storage keys are cut in the middle so their differing ends stay visible, the replay confirmation wraps long paths, the Console repeat count and long durations no longer overflow, an empty Console message shows "(empty)", "1 request" is singular, and the Storage list shows the first 200 entries with a note.
