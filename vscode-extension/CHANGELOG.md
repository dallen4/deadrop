# deadrop-vsc

## 0.3.0

### Minor Changes

- de26e5e: Drops now use a hybrid post-quantum key exchange (ML-KEM-1024 + ECDH P-384) so captured traffic can't be decrypted later by a quantum computer. The grab link's `#` part now carries a secret that feeds the key, so a relay can't sit in the middle, and grabbing needs the full link (or a `<id>#<secret>` drop code) instead of a bare drop ID. Verification no longer sends a hash of the secret. Both sides of a drop need this version: clients send an `X-Deadrop-Protocol` header, and once the worker's `MIN_PROTOCOL_VERSION` is set it answers older clients with a 426 telling them to update instead of letting the handshake stall.

### Patch Changes

- 94bf1e9: When the worker refuses a client's protocol version, drop and grab now show its "update on both ends" message instead of a generic failure. Web and desktop keep it up as a notification until dismissed.
- Updated dependencies [94bf1e9]
- Updated dependencies [de26e5e]
  - shared@1.10.0

## 0.2.0

### Minor Changes

- 8706e8d: Vault secret values are now bound to their environment and name, so a value copied onto another secret's row fails to decrypt instead of loading as the wrong secret. Existing vaults upgrade the first time they're opened. Older clients can't read upgraded values, so update every app that opens the vault.
- c9e6d2a: Vault secrets now support multi-line values. Long keys wrap instead of trailing off, and value fields grow as you type, stay masked until you show them, and save with Cmd/Ctrl+Enter. Paste a `.env` snippet into the name field to add one or many secrets at once. In VS Code, editing now starts from the current value and whitespace is no longer trimmed.

### Patch Changes

- Updated dependencies [8706e8d]
  - shared@1.9.0

## 0.1.15

### Patch Changes

- 57b2c8c: Opening a vault someone shared with you no longer sends a schema write that a read-only token refuses. The secrets table is only created when it's missing.
- c4edf94: Turning cloud sync off in the VS Code extension no longer deletes the vault's Turso database. Turning it back on reattaches to the existing database, and local vaults now copy their secrets into a fresh replica instead of uploading the raw file. The CLI and desktop app share the same path.

## 0.1.14

### Patch Changes

- 2d3815f: Cloud vaults open over Turso's v2 sync. A replica left over from the old v1 protocol is cleared and re-pulled instead of failing with "db file exists but metadata file does not", and a failed move to cloud sync no longer leaves metadata behind that blocks the retry.

## 0.1.13

### Patch Changes

- Updated dependencies [687a8ef]
  - shared@1.8.1

## 0.1.12

### Patch Changes

- 60dccee: Drops and grabs now relay through Cloudflare's TURN network using short-lived credentials issued for each session, instead of a shared relay credential baked into every build. Connections behind restrictive networks should be more reliable, and no long-lived relay secret ships in the CLI, desktop app, extension, or web bundle anymore.

  The `TURN_USERNAME` and `TURN_PWD` environment variables are no longer read and can be removed.

- 76a7a01: Security fixes from an audit of the local-first boundary.
  - Vault names are validated before they reach Turso, so a crafted name can't point at another user's database.
  - The sign-in page only sends a login ticket to a CLI or VS Code callback on your own machine, and both callbacks listen on 127.0.0.1 and check a one-time `state`.
  - Drops enforce their grab limit on every connection.
  - `deadrop grab` keeps received files in the current folder under their bare name, and never overwrites an existing file.
  - `inject` refuses to set loader variables like `NODE_OPTIONS` or `LD_PRELOAD` from a vault. Pass `--allow-env NAME` if you mean it.
  - A `.env` in the working directory can still supply `DEADROP_API_KEY`, but `DEADROP_VAULT_KEY`, `DEADROP_VAULT` and `DEADROP_ENVIRONMENT` are only read from it with `--ci`, and `inject` warns when it skips them. Exported variables always win.
  - Peer-supplied text is escaped before it's printed in the terminal or shown in VS Code.
  - Grabbing a shared vault never replaces one you already have.
  - Drop ids are scrubbed from error reports and analytics.

- Updated dependencies [f26a8cb]
- Updated dependencies [60dccee]
- Updated dependencies [76a7a01]
  - shared@1.8.0

## 0.1.11

### Patch Changes

- Updated dependencies [1b8336b]
- Updated dependencies [3bd129e]
  - shared@1.7.0

## 0.1.10

### Patch Changes

- d40a139: Republish the extension so every platform target is available. The 0.1.9 publish timed out against the marketplace API partway through uploading the per-platform builds, leaving `linux-x64` and `win32-x64` missing. Every vsix is platform specific, so there was no universal build for those users to fall back to and the extension could not be installed on Windows or on the most common Linux target. No extension code changes.
- Updated dependencies [b4279ac]
  - shared@1.6.0

## 0.1.9

### Patch Changes

- Updated dependencies [1502f27]
- Updated dependencies [95d715c]
- Updated dependencies [1502f27]
  - shared@1.5.0

## 0.1.8

### Patch Changes

- Updated dependencies [0817197]
  - shared@1.4.0

## 0.1.7

### Patch Changes

- Updated dependencies [9786cb6]
  - shared@1.3.0

## 0.1.6

### Patch Changes

- 6dfbfb2: Vault sync URLs are now derived from the vault's remote name rather than stored in `.deadroprc`. Existing configs keep working with no migration, since the derived URL is identical to the one previously written. Importing a cloud vault also allocates a fresh local replica path instead of trusting the sender's, which fixes vaults imported from another machine.
- Updated dependencies [6dfbfb2]
- Updated dependencies [bb15b91]
- Updated dependencies [6dfbfb2]
  - shared@1.2.0

## 0.1.5

### Patch Changes

- Updated dependencies [84acb4f]
  - shared@1.1.0

## 0.1.4

### Patch Changes

- 739f85b: Fix vault row action buttons rendering literal `\uXXXX` text instead of their icons — bare unicode escapes in JSX text nodes aren't parsed as string escapes; wrap them in expressions.

## 0.1.3

### Patch Changes

- Updated dependencies [3c4ef57]
  - shared@1.0.0
