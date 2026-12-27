# desktop

## 0.8.0

### Minor Changes

- de26e5e: Drops now use a hybrid post-quantum key exchange (ML-KEM-1024 + ECDH P-384) so captured traffic can't be decrypted later by a quantum computer. The grab link's `#` part now carries a secret that feeds the key, so a relay can't sit in the middle, and grabbing needs the full link (or a `<id>#<secret>` drop code) instead of a bare drop ID. Verification no longer sends a hash of the secret. Both sides of a drop need this version: clients send an `X-Deadrop-Protocol` header, and once the worker's `MIN_PROTOCOL_VERSION` is set it answers older clients with a 426 telling them to update instead of letting the handshake stall.

### Patch Changes

- 94bf1e9: When the worker refuses a client's protocol version, drop and grab now show its "update on both ends" message instead of a generic failure. Web and desktop keep it up as a notification until dismissed.
- Updated dependencies [94bf1e9]
- Updated dependencies [de26e5e]
  - shared@1.10.0

## 0.7.1

### Patch Changes

- 74a85fe: Fix "database is locked" when opening a vault in the desktop app

## 0.7.0

### Minor Changes

- 8706e8d: Vault secret values are now bound to their environment and name, so a value copied onto another secret's row fails to decrypt instead of loading as the wrong secret. Existing vaults upgrade the first time they're opened. Older clients can't read upgraded values, so update every app that opens the vault.
- c9e6d2a: Vault secrets now support multi-line values. Long keys wrap instead of trailing off, and value fields grow as you type, stay masked until you show them, and save with Cmd/Ctrl+Enter. Paste a `.env` snippet into the name field to add one or many secrets at once. In VS Code, editing now starts from the current value and whitespace is no longer trimmed.

### Patch Changes

- Updated dependencies [8706e8d]
  - shared@1.9.0

## 0.6.6

### Patch Changes

- 57b2c8c: Opening a vault someone shared with you no longer sends a schema write that a read-only token refuses. The secrets table is only created when it's missing.
- c4edf94: Turning cloud sync off in the VS Code extension no longer deletes the vault's Turso database. Turning it back on reattaches to the existing database, and local vaults now copy their secrets into a fresh replica instead of uploading the raw file. The CLI and desktop app share the same path.

## 0.6.5

### Patch Changes

- 13b7eef: Requests to the deadrop API keep their JSON body. The desktop's API client dropped `Content-Type`, so the worker ignored what was sent: sync tokens came back read-only even when Full access was chosen and were scoped to the default vault, cloud vaults were provisioned under the default name, and API keys lost their vault and environment.

## 0.6.4

### Patch Changes

- 44c0f15: Cloud sync uses Turso's v2 sync protocol only. Turning sync on for a local vault works again, a failed attempt no longer blocks the retry, and existing cloud vaults open instead of reporting they aren't linked.

## 0.6.3

### Patch Changes

- 9daac1e: Turning on cloud sync for a vault that already has secrets copies them into the cloud copy instead of leaving every write failing, and vault errors now show up instead of failing silently.

## 0.6.2

### Patch Changes

- Updated dependencies [687a8ef]
  - shared@1.8.1

## 0.6.1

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

## 0.6.0

### Minor Changes

- 1b8336b: Show and set API key injection claims in the desktop vault pane. API key rows expand to reveal the `prefix` and `only` claims they carry, and the create flow sets both against a live preview of the variables the key will inject, picking secrets from the environment rather than typing names.

  Issuance now rejects an empty `only` list. Stamped onto a key it would have shaped every run down to nothing while still exiting 0. `inject` refuses such a key too, so a run that would inject nothing fails loudly instead of exiting 0.

  The same rules apply when a key is used, not just when it is issued, so what can be minted and what authenticates never drift apart. No key carries these claims yet, which is what makes one rule at both ends safe to adopt now.

  A prefix is checked for what the platform actually requires, so `=` and whitespace are refused and nothing else is. Names that a shell cannot reach with `$NAME` still arrive in the environment, so the desktop preview warns about them instead of blocking them. The desktop checks a prefix against that same rule before it will issue, and shows the worker's own reason when issuance is refused, rather than one generic message for a plan cap and a bad claim alike.

  Listing keys validates the whole claim rather than just the vault and environment it filters on, so a claim hand-edited to the wrong shape in Clerk's dashboard is dropped from the list instead of being handed to a client to render.

  Creating a cloud vault now requires a signed-in session. `POST /vault` previously accepted an API key, and `deadrop vault create --cloud` on a machine with `DEADROP_API_KEY` set and no login went through on it. An API key carries no plan claims, so the `cloudVaults` cap could not be enforced on that path at all. Use `deadrop login` on any machine that provisions vaults; CI keys are for `inject`.

### Patch Changes

- Updated dependencies [1b8336b]
- Updated dependencies [3bd129e]
  - shared@1.7.0

## 0.5.1

### Patch Changes

- Updated dependencies [b4279ac]
  - shared@1.6.0

## 0.5.0

### Minor Changes

- 1502f27: Rework the actions on each secret in the desktop vault. The row had four cramped icon buttons; it now has three larger ones: reveal, edit, and an overflow menu. Editing opens a modal that renames the key and changes its value in one place, with the value masked until you toggle it.

  The overflow menu adds two things. "Copy to" copies the secret to the clipboard or into another environment in the same vault, marking any environment that already holds a secret of that name so you can see it is a replacement before you click. "Drop secret" hands a single secret to the drop flow, rather than making you share the whole vault to send one value.

  Clicking a secret name copies the name, and clicking a revealed value copies the value. Revealed values now render on their own line under the row and are clipped at the pane edge, so revealing a long secret no longer reflows the list.

  The header also picks up a docs button that opens the documentation in your browser instead of navigating the app window away.

### Patch Changes

- 1502f27: Stop the cloud sync toggle from deleting your cloud vault. Clicking "Synced" sent `DELETE /vault/:name`, which destroyed the Turso database and every token minted from it in a single click, with no confirmation. Turning sync back on then provisioned an empty database in its place.

  Turning sync off is now local only. The cloud vault and its contents survive, so turning it back on reattaches to the existing database and mints a fresh credential instead of provisioning a new one. Deleting the cloud copy moved to its own item in the vault menu, behind a dialog that spells out what is destroyed and asks you to type the vault name.

- Updated dependencies [1502f27]
- Updated dependencies [95d715c]
- Updated dependencies [1502f27]
  - shared@1.5.0

## 0.4.1

### Patch Changes

- 78c16c4: Fix worker API calls failing in the desktop app. The webview origin (`tauri://localhost` in a packaged build, `http://localhost:1420` under `tauri dev`) is not in the worker's CORS allowlist, so anything the window sent to the API was blocked before it left. Requests to the API now leave from Rust through `@tauri-apps/plugin-http`, the same path Clerk already used, which sidesteps CORS instead of asking the worker to trust a desktop origin any caller could claim. This covers vault API keys, cloud vault provisioning and token issuance, and drop/grab session calls.

  Packaged builds can also opt into the webview inspector with `pnpm tauri build --features devtools`. Plain release builds still ship without it, so right-click and the inspector hotkey do nothing there.

## 0.4.0

### Minor Changes

- 0817197: Manage CI service tokens from the desktop app. Each environment in a cloud vault you own now splits into Secrets and API Keys sections: the API Keys section lists the keys already scoped to that vault and environment with their active, expired, or revoked state, and issues new ones without dropping to the CLI. A new key is shown once when it is created, since that is the only time it can be read back. A local vault, or a cloud vault shared with you, keeps the plain secrets list it had before, because neither has keys to manage.

  Adding a secret moved into a dialog behind an "Add secret" row rather than a form sitting open at the bottom of the list, and both dialogs name the vault and environment being written to so a secret cannot be added to the wrong environment by accident.

  `shared` gains the `AuthScopes` enum, previously worker-only, so any surface can name the scope it is filtering keys on.

### Patch Changes

- Updated dependencies [0817197]
  - shared@1.4.0

## 0.3.3

### Patch Changes

- b24199d: The vault page splits into a sidebar and a content pane. Environments and Credentials move to a left rail, and the environment tabs, secrets and credential controls render beside it instead of stacking underneath.

## 0.3.2

### Patch Changes

- ba4fee8: The vault page header is now the vault's name, and clicking it opens the switcher. Previously "Vault" sat as a static heading with a separate dropdown button beside it, which buried the one thing you actually want to see. The switcher marks the active vault, and still holds "New vault" and "Import vault".

## 0.3.1

### Patch Changes

- 61c2d46: Hide the vault write controls on a cloud vault someone shared with you. Adding secrets and environments, and the per-secret edit and delete actions, are replaced with a "Shared with you, read-only." note, so the app no longer offers writes that the read-only sync token would reject. Local vaults have no owner and stay writable.
- Updated dependencies [9786cb6]
  - shared@1.3.0

## 0.3.0

### Minor Changes

- 6dfbfb2: Manage vault sync credentials from the desktop app. A new Credentials tab shows the vault's current token and issues fresh ones with an explicit access level and expiry, and a break-glass rotate invalidates every token for the database at once, immediately minting and saving a replacement so your own sync keeps working. Tokens still default to read-only when no access level is given.
- 6dfbfb2: Share a cloud vault by dropping it. "Share vault" on the desktop vault page and the new `deadrop vault drop` command mint a read-only, expiring token for the environments you pick and hand it over the same peer-to-peer drop everything else uses. The recipient gets an "Add to my vaults" action on the desktop grab screen, and `deadrop grab` writes the vault into a local or global config and makes it active. Only the vault's owner can share it, and access lapses on its own when the token expires.

### Patch Changes

- Updated dependencies [6dfbfb2]
- Updated dependencies [bb15b91]
- Updated dependencies [6dfbfb2]
  - shared@1.2.0

## 0.2.3

### Patch Changes

- 4dd8c79: The desktop version is now synced from `package.json` into `tauri.conf.json`, `Cargo.toml`, and `Cargo.lock` as part of `changeset version`. Changesets only bumps `package.json`, but Tauri names every bundle from `tauri.conf.json`, so the two drifted silently: the `deadrop-desktop@0.2.2` release shipped a full set of assets named `0.1.0`, which broke checksum lookups and made the installed version impossible to identify.

  `pnpm -F desktop sync-version` writes the three files, and `--check` fails instead of writing so Desktop CI catches a bump that bypassed changesets.

## 0.2.2

### Patch Changes

- 05c080e: Bumped up the size of the navbar title, logo, nav links, and avatar for better legibility, and fixed inconsistent vertical spacing on the Drop/Grab pages so they now match Home/Vault.
- acda39a: Fixed a bug where the desktop app's vault config silently failed to save, so vaults never survived an app restart. The CLI now also falls back to the same shared vault config (in the OS app-data directory) whenever it's run outside a project with its own `.deadroprc` — so a vault created in the desktop app is immediately usable from the CLI, and vice versa, with no import step needed.
- 5fd1702: The vault page no longer silently creates a `default` vault on first visit — it now asks before setting one up. You can also import an existing vault created by the `deadrop` CLI or the VS Code extension (via its project-level `.deadroprc`) into the desktop app instead of starting from scratch.

## 0.2.1

### Patch Changes

- 40218b6: Release CI now auto-tags desktop releases on publish instead of requiring a manual `deadrop-desktop@*` tag push, and desktop CI/publish builds use prod Clerk credentials instead of placeholders.

## 0.2.0

### Minor Changes

- 84acb4f: First alpha release of the deadrop desktop app (macOS only, unsigned).
  A native window for drop, grab, and vault management: shares one Clerk
  session with the CLI via the OS keychain, a local SQLite vault with
  optional Turso cloud sync, and handshake branding. Install via
  `deadrop desktop install` or `install-desktop.sh`.

### Patch Changes

- Updated dependencies [84acb4f]
  - shared@1.1.0
