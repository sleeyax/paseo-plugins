# Imported settings are written to the files and the plugin reloaded

Paseo's public API gives a plugin no way to read or write another plugin's settings: `settingsRpc` and `useRpc` only reach the calling plugin's own installation.
Settings Transfer therefore reads and writes `$PASEO_HOME/plugin-settings/<plugin-id>/<settings-id>.json` itself, the same way Paseo's settings store does.
Nothing watches those files, so the owning plugin's `subscribe()` does not fire and connected apps get no update; running `paseo plugin reload <id>` afterwards is what makes the plugin read them again.

The daemon would route a settings RPC to any plugin ID, since it does not check which plugin sends one, and that would bring Paseo's validation and live updates along.
It is not used, because it goes through Paseo's private wire protocol, which can change in any release, while the files and the CLI are documented.

## Consequences

- Nothing validates imported values against the owning plugin's schema; a bad value shows up as `invalid` in that plugin's settings.
- Without the `paseo` CLI on the daemon's `PATH`, changed plugins are not reloaded and the user has to reload them.
- Install sources come from `paseo plugin ls --json`, so a missing CLI also leaves them out of an export.
- Should Paseo add an API for other plugins' settings, it replaces both the file access and the reload.
