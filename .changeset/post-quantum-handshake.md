---
'shared': minor
'cli': minor
'web': minor
'desktop': minor
'deadrop-vsc': minor
'worker': minor
---

Drops now use a hybrid post-quantum key exchange (ML-KEM-1024 + ECDH P-384) so captured traffic can't be decrypted later by a quantum computer. The grab link's `#` part now carries a secret that feeds the key, so a relay can't sit in the middle, and grabbing needs the full link (or a `<id>#<secret>` drop code) instead of a bare drop ID. Verification no longer sends a hash of the secret. Both sides of a drop need this version: clients send an `X-Deadrop-Protocol` header, and once the worker's `MIN_PROTOCOL_VERSION` is set it answers older clients with a 426 telling them to update instead of letting the handshake stall.
