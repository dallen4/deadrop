---
'shared': patch
'cli': patch
'web': patch
'desktop': patch
'deadrop-vsc': patch
'worker': patch
---

When the worker refuses a client's protocol version, drop and grab now show its "update on both ends" message instead of a generic failure. Web and desktop keep it up as a notification until dismissed.
