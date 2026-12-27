# cli

## 1.15.0

### Minor Changes

- de26e5e: Drops now use a hybrid post-quantum key exchange (ML-KEM-1024 + ECDH P-384) so captured traffic can't be decrypted later by a quantum computer. The grab link's `#` part now carries a secret that feeds the key, so a relay can't sit in the middle, and grabbing needs the full link (or a `<id>#<secret>` drop code) instead of a bare drop ID. Verification no longer sends a hash of the secret. Both sides of a drop need this version: clients send an `X-Deadrop-Protocol` header, and once the worker's `MIN_PROTOCOL_VERSION` is set it answers older clients with a 426 telling them to update instead of letting the handshake stall.

### Patch Changes

- 94bf1e9: When the worker refuses a client's protocol version, drop and grab now show its "update on both ends" message instead of a generic failure. Web and desktop keep it up as a notification until dismissed.
- Updated dependencies [94bf1e9]
- Updated dependencies [de26e5e]
  - shared@1.10.0

## 1.14.0

### Minor Changes

- 8706e8d: Vault secret values are now bound to their environment and name, so a value copied onto another secret's row fails to decrypt instead of loading as the wrong secret. Existing vaults upgrade the first time they're opened. Older clients can't read upgraded values, so update every app that opens the vault.

### Patch Changes

- Updated dependencies [8706e8d]
  - shared@1.9.0

## 1.13.0

### Minor Changes

- 69dd31a: Add `deadrop apiKeys list` to show the API keys for a cloud vault environment, with their status and what they inject. `--json` prints them for scripts.

### Patch Changes

- 57b2c8c: Opening a vault someone shared with you no longer sends a schema write that a read-only token refuses. The secrets table is only created when it's missing.
- c4edf94: Turning cloud sync off in the VS Code extension no longer deletes the vault's Turso database. Turning it back on reattaches to the existing database, and local vaults now copy their secrets into a fresh replica instead of uploading the raw file. The CLI and desktop app share the same path.

## 1.12.5

### Patch Changes

- 2d3815f: Cloud vaults open over Turso's v2 sync. A replica left over from the old v1 protocol is cleared and re-pulled instead of failing with "db file exists but metadata file does not", and a failed move to cloud sync no longer leaves metadata behind that blocks the retry.

## 1.12.4

### Patch Changes

- ae2442d: macOS standalone binaries launch again. They shipped with a broken signature that Apple Silicon kills on start, so `deadrop` exited with `killed` before running any command.

## 1.12.3

### Patch Changes

- Updated dependencies [687a8ef]
  - shared@1.8.1

## 1.12.2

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

## 1.12.1

### Patch Changes

- 1b8336b: Show and set API key injection claims in the desktop vault pane. API key rows expand to reveal the `prefix` and `only` claims they carry, and the create flow sets both against a live preview of the variables the key will inject, picking secrets from the environment rather than typing names.

  Issuance now rejects an empty `only` list. Stamped onto a key it would have shaped every run down to nothing while still exiting 0. `inject` refuses such a key too, so a run that would inject nothing fails loudly instead of exiting 0.

  The same rules apply when a key is used, not just when it is issued, so what can be minted and what authenticates never drift apart. No key carries these claims yet, which is what makes one rule at both ends safe to adopt now.

  A prefix is checked for what the platform actually requires, so `=` and whitespace are refused and nothing else is. Names that a shell cannot reach with `$NAME` still arrive in the environment, so the desktop preview warns about them instead of blocking them. The desktop checks a prefix against that same rule before it will issue, and shows the worker's own reason when issuance is refused, rather than one generic message for a plan cap and a bad claim alike.

  Listing keys validates the whole claim rather than just the vault and environment it filters on, so a claim hand-edited to the wrong shape in Clerk's dashboard is dropped from the list instead of being handed to a client to render.

  Creating a cloud vault now requires a signed-in session. `POST /vault` previously accepted an API key, and `deadrop vault create --cloud` on a machine with `DEADROP_API_KEY` set and no login went through on it. An API key carries no plan claims, so the `cloudVaults` cap could not be enforced on that path at all. Use `deadrop login` on any machine that provisions vaults; CI keys are for `inject`.

- Updated dependencies [1b8336b]
- Updated dependencies [3bd129e]
  - shared@1.7.0

## 1.12.0

### Minor Changes

- b4279ac: Let a CI API key carry the shaping for the runs that use it. `deadrop apiKeys create` takes `--only` to name the secrets the key injects and `--prefix` to rename them, both optional. The claims travel with the key, so a pipeline sets `DEADROP_API_KEY` and gets the right variables under the right names without repeating the flags at every call site.

  A run can narrow what the key allows but never widen it. `inject --only` may pick a subset of the key's list, and naming anything outside it fails rather than injecting it. An `inject --prefix` that disagrees with the key's warns and the key's prefix is used.

  These claims shape what `inject` writes into the process, not what the key can read. Secrets never pass through the worker, so filtering happens on your machine, and a short lived Turso token covers the whole vault database. What actually separates environments is that each one has its own encryption key: a key issued for `production` cannot decrypt anything from `development`. Secret names and environment names are stored unencrypted and stay visible across environments, the same way a committed `.env.example` lists names without values.

### Patch Changes

- Updated dependencies [b4279ac]
  - shared@1.6.0

## 1.11.3

### Patch Changes

- Updated dependencies [1502f27]
- Updated dependencies [95d715c]
- Updated dependencies [1502f27]
  - shared@1.5.0

## 1.11.2

### Patch Changes

- 0817197: API keys move from `POST /auth/key` to an `/auth/keys` collection that serves both issuance and listing. `GET /auth/keys` returns the caller's `vault:inject` keys for a vault and environment, filtered by scope and by the claims the key was minted with, and returns only each key's id, name, and expired/revoked state. It resolves the vault name the same way issuance does, so a caller passes the local vault name it already knows and never has to construct the hashed cloud name itself.

  `deadrop apiKeys create` follows the route to its new path. The old `/auth/key` path is gone, so a CLI older than this release cannot create keys once the worker deploys.

- Updated dependencies [0817197]
  - shared@1.4.0

## 1.11.1

### Patch Changes

- c3370db: `deadrop inject --ci` no longer needs `--no-sync`. A CI key mints a read-only token against a replica that gets thrown away at the end of the job, so there is nothing to replicate into and no permission to do it. Passing `--no-sync` alongside `--ci` still works and changes nothing.

## 1.11.0

### Minor Changes

- 513aca6: `deadrop apiKeys create` now hands back both variables a pipeline needs — the API key and the environment's `DEADROP_VAULT_KEY` — instead of leaving you to dig the second out of `.deadroprc`. They are shown on an alternate screen, the same one `less` and `vim` use, so nothing is left in your terminal scrollback once you dismiss it.

  `--copy` puts both on your clipboard without displaying them, and `--print` writes them to stdout so they can be piped. Writing to a non-interactive stream now requires `--print` rather than happening by default, so a script or agent capturing output cannot pick a key up by accident.

- aba5283: `deadrop init --global` initializes deadrop in your OS app-data directory rather than the current one. That is the config the CLI falls back to when a project has no `.deadroprc` of its own, and the same one the desktop app uses — until now it could only be created by the desktop app or by grabbing a shared vault.
- 532b198: `deadrop inject` gains `--only` and `--prefix`, so one environment can serve jobs that need different slices of it. `--only NAME,NAME` injects just those secrets and fails on a name the environment does not have, rather than silently injecting nothing. `--prefix VITE_` renames every injected variable, so a value can be stored once and handed to a bundler that expects its own prefix.

  `--only` matches the names as stored, so the list reads the same as `vault env list`; `--prefix` applies afterwards.

### Patch Changes

- 427a642: Fix `deadrop inject` failing on a read-only cloud vault with "SQL write operations are forbidden". It bootstrapped the `secrets` table on every connection, which a read-only sync token rejects — so a CI run using an API key, or anyone reading a vault shared with them, could not open the vault at all. Cloud vaults already carry that table from Turso, so it is only created for local ones now.

  Replication is a write too, so `--no-sync` reads the cloud vault directly over the network instead of building a local replica. That is the right mode for a cold read in CI, where the replica is a throwaway and there is nothing to keep in sync.

## 1.10.0

### Minor Changes

- 7e9f58e: Issue and use scoped API keys for CI. `deadrop apiKeys create` walks you through picking one of your cloud vaults and one of its environments, then prints a key bound to exactly that pair — pass `-v`/`-e` to skip the prompts, or `-y` to skip the confirmation. Keys are named with the vault, environment and issue time so they are easy to tell apart and revoke in your Clerk account.

  Set that key as `DEADROP_API_KEY` alongside `DEADROP_VAULT_KEY` and `deadrop inject --ci -- <command>` needs nothing else: the vault and environment both come from the key's own claims, so a pipeline needs no config file, no `DEADROP_VAULT`, and no `DEADROP_ENVIRONMENT`. The token it mints is read-only and expires in five minutes. `--ci` fails immediately naming whichever variable is missing, instead of falling back to an interactive sign-in that cannot succeed in a container.

  Token minting is also more dependable everywhere. A cloud vault configured in `.deadroprc` mints again when its cached token is absent or `--refresh-token` is given, the minted token is applied to the vault it was issued for, and a vault that no longer exists, a rejected key, or an unexpected response now stop the run with a readable message rather than injecting nothing and exiting successfully.

- 40ca91a: Add a `--debug` flag for verbose diagnostic output, and route stray `console` calls through it. `vault import` no longer prints the resolved `.env` path on every run, and failed logins, vault creations, and cloud replica deletions no longer dump raw errors or response bodies unless `--debug` is set.

### Patch Changes

- 8675f04: Commands that talk to the deadrop API now share one client, so being signed out reports the same "run `deadrop login`" message everywhere instead of a different one per command. `deadrop vault delete` checks up front rather than discovering it through a rejected request.
- 9bef92f: Fix `npm install deadrop` failing with `ETARGET No matching version found for shared@1.2.0`.

  The private `shared` workspace package was declared in `dependencies`, so publishing rewrote `workspace:*` into a concrete version of an unrelated public package named `shared`. It is now stripped from the manifest at publish time, alongside the existing `cli` to `deadrop` rename. `shared` stays a real dependency in the repo so a shared-only change still cascades a version bump to the CLI, which is required because esbuild bundles it into the published artifact.

- 7d51678: Bind the `SIGINT`/`SIGTERM`/`SIGQUIT` handlers to the signals they were meant for. `for...in` iterated the array's indices, so they registered against `"0"`, `"1"`, and `"2"` and never fired.
- Updated dependencies [9786cb6]
  - shared@1.3.0

## 1.9.0

### Minor Changes

- 58ce7e1: Added `deadrop vault list` to show every vault in the config, marking the active one. `deadrop vault use` now prompts you to pick from that list when you run it without a name, instead of failing.
- 6dfbfb2: Share a cloud vault by dropping it. "Share vault" on the desktop vault page and the new `deadrop vault drop` command mint a read-only, expiring token for the environments you pick and hand it over the same peer-to-peer drop everything else uses. The recipient gets an "Add to my vaults" action on the desktop grab screen, and `deadrop grab` writes the vault into a local or global config and makes it active. Only the vault's owner can share it, and access lapses on its own when the token expires.

### Patch Changes

- 6dfbfb2: Vault sync URLs are now derived from the vault's remote name rather than stored in `.deadroprc`. Existing configs keep working with no migration, since the derived URL is identical to the one previously written. Importing a cloud vault also allocates a fresh local replica path instead of trusting the sender's, which fixes vaults imported from another machine.
- Updated dependencies [6dfbfb2]
- Updated dependencies [bb15b91]
- Updated dependencies [6dfbfb2]
  - shared@1.2.0

## 1.8.0

### Minor Changes

- 733aa0b: Added `deadrop desktop uninstall`, and an `--uninstall` flag to `install-desktop.sh`. Installing the desktop app on Linux writes to three places (the AppImage in `~/.local/bin`, a `.desktop` entry, and an icon under the hicolor theme), and nothing removed any of them — anyone who tried the app and deleted the AppImage by hand was left with a dead launcher in their application menu pointing at a missing binary.

  Both paths remove the AppImage, its version sidecar, the desktop entry, and the installed icon, then refresh the desktop and icon caches. Icons are swept across every hicolor size bucket, since the install picks its bucket from the extracted PNG's own dimensions and uninstall can't recompute it. On macOS this removes `/Applications/deadrop.app`; on Windows it points at Settings > Apps, since the NSIS installer owns its own uninstaller.

  The flag exists on the shell script as well as the CLI because installing via `curl … | sh` doesn't get you the CLI, which would have left those users with no way to undo the install.

### Patch Changes

- c96cb92: Installing the desktop app on Linux now registers it with the desktop environment. `deadrop desktop install` and `install-desktop.sh` previously placed an AppImage in `~/.local/bin` and stopped, so it never appeared in the application menu. Both now write a freedesktop `.desktop` entry and install the app icon, degrading gracefully when the icon can't be extracted or the desktop-database tools aren't present.
- 507dd22: Three Linux setup fixes found while building the Linux sandbox:
  - The keychain-unavailable message no longer hardcodes `apt-get` — it now lists the Ubuntu/Debian, Fedora/RHEL, and Arch commands, matching what `install.sh` already prints. Fedora and Arch users were being told to run a command that doesn't exist on their system.
  - Desktop AppImage selection is now architecture-aware in both `deadrop desktop install` and `install-desktop.sh`. Previously either would take the first `.AppImage` on a release regardless of arch, which would have handed x64 users an aarch64 binary as soon as a second Linux build shipped. A release with no build for your platform now says so explicitly instead of reporting "no release found".
  - `deadrop init` accepts `-y`/`--yes` and skips its `.gitignore` prompt automatically in a non-TTY shell or when `CI` is set, so it can complete unattended in Dockerfiles, CI, and provisioning scripts.

- b8fb954: `install.sh` and `install-desktop.sh` are now POSIX sh instead of bash. Both are documented as `curl -fsSL https://deadrop.io/install.sh | sh`, but both opened with `set -euo pipefail` — and `/bin/sh` is dash on Debian and Ubuntu, which has no `pipefail`. The documented command therefore failed on line 2 with `set: Illegal option -o pipefail` on the two most common desktop Linux distributions, installing nothing. Fedora and macOS were unaffected because `/bin/sh` is bash there, which is why this went unnoticed.

  `install.sh` also used two further bashisms (`&>` redirection and `[[ =~ ]]`), now replaced with POSIX equivalents. Dropping `pipefail` additionally makes the "Could not determine latest release tag" error reachable — previously a release-tag lookup that matched nothing aborted the script silently, before its own error message could print.

  The Linux sandbox now runs `install.sh` under `sh` rather than `bash`, so this class of bug fails the suite instead of shipping.

## 1.7.0

### Minor Changes

- 1f24f1c: `deadrop desktop install` (and the desktop-update prompt in `deadrop update`) now works on Windows and Linux, not just macOS — silent NSIS install on Windows, an AppImage placed in `~/.local/bin` on Linux. `install-desktop.sh` also gained Linux support; Windows still goes through the CLI for now (no native shell there).

## 1.6.0

### Minor Changes

- acda39a: Fixed a bug where the desktop app's vault config silently failed to save, so vaults never survived an app restart. The CLI now also falls back to the same shared vault config (in the OS app-data directory) whenever it's run outside a project with its own `.deadroprc` — so a vault created in the desktop app is immediately usable from the CLI, and vice versa, with no import step needed.

## 1.5.0

### Minor Changes

- 84acb4f: Added `deadrop desktop install` to install (or update, if already
  installed) the desktop app; macOS only for now. `deadrop update` now
  also offers to update desktop automatically if it's already installed
  (`--skip-desktop` to opt out).

  The OS keychain service name used for cached credentials changed from
  `deadrop-cli` to `deadrop`, shared with the new desktop app so signing
  in on one signs you in on both. Existing `deadrop-cli` entries migrate
  automatically and transparently on first run after upgrading.

### Patch Changes

- Updated dependencies [84acb4f]
  - shared@1.1.0

## 1.4.1

### Patch Changes

- 30c68e8: Fix `deadrop inject` failing with "Vault not found" on local (non-cloud) vaults. It now only mints a cloud token for cloud vaults or the config-free CI path; local vaults read directly from their SQLite file with no network call.

## 1.4.0

### Minor Changes

- 76a0da8: Add `deadrop vault env list` and `deadrop vault env add <name>` to manage per-vault environments, and `deadrop vault use --environment <env>` to switch environments while changing vaults. New vaults are now seeded with both `development` and `production` environments.

  `deadrop inject` now mints a fresh read-only vault token from the new `/vault/tokens` endpoint whenever no usable token is cached, so it works from a clean checkout. Pass `--refresh-token` to force a new token even when one is cached.

  `deadrop inject` also gains a config-free CI mode: set `DEADROP_VAULT_KEY` (the environment's decryption key) to skip config discovery entirely, selecting the vault and environment via `DEADROP_VAULT`/`DEADROP_ENVIRONMENT` (or `-v`/`-e`). In this mode it authenticates to the worker with `DEADROP_API_KEY` when no interactive session is present.

## 1.3.1

### Patch Changes

- db51034: Fix `deadrop login` failing before the sign-in ticket reaches the CLI.
  The CLI no longer double-encodes the auth redirect URL, so the browser
  handoff completes instead of throwing an invalid-URL error. The web
  callback now surfaces token and redirect failures instead of silently
  redirecting with a bad token, and the sign-in token lifetime is widened
  to 60s to avoid spurious expiries.

## 1.3.0

### Minor Changes

- dffbf8d: Credentials are now stored in the OS keychain (macOS Keychain, Linux
  Secret Service via `libsecret`, Windows Credential Vault) instead of a
  plaintext `.deadrop/creds` file. Existing plaintext credentials are
  removed automatically on first run after upgrading, with a prompt to
  sign in again.

  Added `deadrop whoami` to check sign-in status without a full
  login/logout cycle. `deadrop login` failures now point at the actual
  platform-specific fix (libsecret on Linux, the OS keychain access
  prompt on macOS/Windows) instead of a Linux-only message.

## 1.2.0

### Minor Changes

- adbfaa9: Added a `deadrop inject -- <command>` command — runs a command with
  the active (or selected) vault's secrets injected directly into its
  environment. Secrets are decrypted in memory and never written to
  disk, replacing the export-to-`.env`-then-source pattern for local
  dev and CI/CD.

  Supports `-v/--vault`, `-e/--environment`, `-c/--config` (explicit
  config file, JSON or YAML, for CI), and `--no-override`. Forwards
  SIGINT/SIGTERM/SIGHUP to the child and exits with its exit code.

## 1.1.0

### Minor Changes

- 34561ab: Added a `deadrop update` command — run it and the CLI checks for a
  newer release, downloads and verifies it, and reports the version
  change. Works whether you installed via `npm`/`pnpm`/`yarn`/`bun` or
  the standalone binary from `install.sh`.

  `install.sh` also now shows a progress bar while downloading the
  binary instead of running silently.

## 1.0.1

### Patch Changes

- af49fbb: Fix broken `drop`/`grab` in the published v1.0.0 CLI.

  TURN credentials were never baked into either compiled distribution
  (the npm package's esbuild bundle, and the standalone Bun release
  binaries), so every real install crashed on first peer connection with
  `InvalidAccessError: IceServers username cannot be null`. Both build
  scripts now require and bake `TURN_USERNAME`/`TURN_PWD` alongside the
  other platform constants.

  Also fixes the printed grab link pointing at the Worker API domain
  instead of the web app — `deadrop drop`'s grab link/QR code now
  resolves to a page a recipient can actually open.

## 1.0.0

### Major Changes

- 3c4ef57: deadrop 1.0.0 — first stable platform release.

  Cloud vault subscription lifecycle: vaults are now locked (reads/writes
  blocked, tokens rotated) when a subscription is canceled and restored when
  it reactivates, driven by the Clerk billing webhook through a service-authed
  Worker endpoint. Turso provisioning + lifecycle helpers are consolidated into
  a single `shared/lib/turso` module.

### Patch Changes

- Updated dependencies [3c4ef57]
  - shared@1.0.0

## 0.3.0

### Minor Changes

- 059f4f9: Refactor to Bun binary compilation patterns
