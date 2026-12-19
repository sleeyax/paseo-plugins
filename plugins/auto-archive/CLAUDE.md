# Working on this plugin

Run `paseo plugin reload auto-archive`, then `paseo plugin logs auto-archive`, after every change, yourself.
The reload is the only compile check of the two bundles.

Read `docs/adr/` before changing how the plugin reaches Paseo, which rules can be turned off, where the archive list lives, or how the project filter is keyed.

## Traps

- On daemons before 0.22.0, `paseo.workspaces.archive()` deletes a Paseo-owned worktree with commits no remote has, and before 0.19.0 one with uncommitted changes too; the confirmation lives only in the app. Keep `safetyReason` and the git check out of reach of every setting.
- From 0.22.0, `archive()` runs Paseo's checks and every plugin's `workspace.archive.before` hook, and a warning makes it return `archivedAt: null` with `warnings` instead of archiving. Never pass `force`: that skips the checks.
- `workspaces.list()` and `agents.list()` leave background workspaces and agents out unless `filter.includeBackground` is true, and `agents.list()` returns `{ agent, project }` entries.
- `workspace.activityAt` is always null; idle time comes from `statusEnteredAt`, `lastUserMessageAt` and the agents' `updatedAt`.
- A workspace's `status` rolls up its agents but leaves background agents out, so the busy check looks at every agent itself.
- Give every field added to `shared/settings.ts` a `.default()`, or every saved document reads as `invalid`.
- The daemon kills a plugin RPC at 30 seconds, so the RPCs only start work and the result arrives through the `watchState` subscription.

## Tests

Tests run on Node's type stripping: relative imports keep their `.ts` extension, and nothing a test imports may use parameter properties, enums or other emitted TypeScript.
