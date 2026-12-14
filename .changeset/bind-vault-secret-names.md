---
'shared': minor
'cli': minor
'desktop': minor
'deadrop-vsc': minor
---

Vault secret values are now bound to their environment and name, so a value copied onto another secret's row fails to decrypt instead of loading as the wrong secret. Existing vaults upgrade the first time they're opened. Older clients can't read upgraded values, so update every app that opens the vault.
