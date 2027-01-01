---
'shared': minor
'cli': minor
---

Add `deadrop vault push`, which copies vault secrets into a hosting or CI platform's secret store: Cloudflare Workers and Pages, Vercel, and GitHub Actions. `vault sync` and `vault export` now quote values that need it, so ones containing `#` or edge spaces load back correctly.
