# Working on this plugin

Run `paseo plugin reload discord-rich-presence` after every change, then read `paseo plugin logs discord-rich-presence`.
The reload is the only compile check of the two bundles, so run it yourself rather than handing it to the user.

Read `docs/adr/0003-paseo-is-read-through-the-plugins-own-account.md` before changing how the server reads Paseo.
Read `docs/adr/0002-project-levels-are-keyed-by-project-key.md` before changing how per-project levels are keyed.

New UI is built from the tokens in `client/theme.ts` and the controls in `client/ui.tsx`, which mirror Paseo's own controls in `packages/app/src/components/ui`.
`client/preview.tsx` uses Discord's colours on purpose, because it shows what Discord will show.

## Traps

**CommonJS dependencies.** The daemon's compiler rewrites esbuild's lazy CommonJS interop getters into eager reads (`makeHermesInteropEager`).
A CommonJS package, including anything built by tsup or esbuild, then exports `undefined` and fails at load with `class extends value undefined`; pre-bundling it does not help.
Use an ESM package, or write the code out yourself, as `server/ipc.ts` does for Discord's IPC protocol.

**Daemon data.** Three things the daemon's API does not tell you:
- `workspace.activityAt` arrives as null, so the daemon's `activity_at` sort ranks nothing and `rankWorkspaces` does the ranking.
- `agents.list({ scope: "active" })` still returns closed and archived sessions.
- The workspace focused in the app cannot be read: the daemon keeps the app's heartbeat private to the session that sent it.

**New settings fields.** Give every field added to `shared/settings.ts` a `.default()`.
Without one, every document saved before the field existed reads as `invalid`: the service keeps its previous settings and the panel shows an error instead of the settings.

**Tests run on Node's type stripping.** Keep the `.ts` extension on relative imports, and write erasable TypeScript in any module a test imports.
