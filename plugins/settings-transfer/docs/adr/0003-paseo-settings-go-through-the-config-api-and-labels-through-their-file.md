# Paseo's settings go through the config API, and labels through their file

Settings Transfer also carries Paseo's own settings: workspace labels, agent and terminal profiles, provider settings and a few daemon and agent settings.
Everything stored on a client device, such as the theme or keyboard shortcuts, is out of reach of a plugin and is left out.

The config settings are read with `paseo.config.get()` and written with `paseo.config.patch()`, the documented SDK surface.
The daemon validates a patch and applies every path Settings Transfer writes without a restart.
`skills.selection` is left out, because `config.patch` drops it and the SDK has no other way to set it.

Labels have no such API: the SDK cannot read a label's colour, and Paseo only creates a label by assigning it to a workspace.
Settings Transfer therefore reads and writes `$PASEO_HOME/projects/workspace-labels.json` itself and tells the user to restart the daemon.
Restarting it from the plugin was rejected, since that stops every running agent.
A connection of the plugin's own to the daemon, creating each label by assigning it to a workspace and removing it again, was rejected for the reason in [0001](0001-imported-settings-are-written-to-the-files-and-the-plugin-reloaded.md): it goes through Paseo's private wire protocol.
The API that would replace the file is requested in [getpaseo/paseo#11433](https://github.com/getpaseo/paseo/discussions/11433).

Labels are only added or recoloured, never deleted, by an import or a restore: deleting a label takes it off every workspace, and a restore cannot put it back on them.

## Consequences

- The daemon reads the label file once and writes it whole from memory on every label change, so a change before the restart undoes the import; the result screen says so.
- No label is written while `workspace-labels.transaction.json` exists, because the daemon rolls that change back on its next start and would overwrite the import.
- Unlike [0002](0002-settings-are-exported-as-they-are.md), a provider's `command` and `env` are never exported: they hold host paths and API keys, and `config.patch` merges a provider, so this host's values stay.
- A config setting the daemon rejects fails Paseo's part of the import as a whole; labels are only written once the config was taken.
- Once Paseo ships a label API, it replaces the file access and the restart.
