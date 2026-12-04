---
"react-devbelt": patch
---

The toolbar appears about 300ms sooner after a page load: its code is fetched as soon as the app
imports `<DevBelt />`, and it no longer waits behind a Suspense fallback.
