# Recent archives are kept on disk

The plugin writes the workspaces it archived to `archived.json` in its data directory (`server.dataDir`, which is `$PASEO_HOME/plugin-data/auto-archive/`), newest first, trimmed to the size the settings allow.
Settings would not do: the server can read them but only a client can write them.
The public API has no way to list archived workspaces or undo an archive, so this file is what the settings screen's list comes from.
The workspace metadata stamp records the same on the workspace itself, for anyone looking from the other side.
