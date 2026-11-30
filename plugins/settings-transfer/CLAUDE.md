# Working on this plugin

Run `paseo plugin reload settings-transfer`, then `paseo plugin logs settings-transfer`, after every change, yourself.
The reload is the only compile check of the two bundles.

Read `docs/adr/` before changing how imported settings reach the owning plugin, or before teaching the import about a particular plugin's settings.

## Traps

- Never reload this plugin from its own RPC: the reload tears down the process that is answering it.
- The daemon kills a plugin RPC at 30 seconds, so each reload is its own RPC, driven one at a time by the client after Apply.
- Plugin and settings IDs read from an import become path segments under `plugin-settings/`; every schema that takes one must keep the patterns in `shared/bundle.ts`.
- A backup must record installed plugins that have no saved settings as empty, or a restore cannot delete settings an import created later.
- Give every field added to `shared/settings.ts` a `.default()`, or every saved document reads as `invalid`.
- `paseo.config.patch()` silently drops any field `pickSupportedPatchFields` in Paseo's `daemon-config-store.ts` does not list, such as `skills`; check it there before adding a path to `CONFIG_SETTINGS`.

## Tests

Tests run on Node's type stripping: relative imports keep their `.ts` extension, and nothing a test imports may use parameter properties, enums or other emitted TypeScript.
