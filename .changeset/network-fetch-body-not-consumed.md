---
"react-devbelt": patch
---

Fix the network plugin breaking `fetch` calls that pass a `Request` or a stream body (as oRPC and similar clients do), which made queries fail and retry.
