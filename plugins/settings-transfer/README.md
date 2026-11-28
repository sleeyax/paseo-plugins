# Settings Transfer

Copies plugin settings from one Paseo host to another, so a second machine doesn't need every setting entered again by hand.
Backups let you undo an import.

## Installation

Requires:

- Paseo 0.16 or newer
- The `paseo` CLI on the daemon's `PATH`, to reload plugins after an import and to record where each plugin was installed from

```sh
paseo plugin add github:sleeyax/paseo-plugins:plugins/settings-transfer
```

Update with `paseo plugin update settings-transfer`.
To install from source, see the [root README](../../README.md#from-source).

Install it on both hosts.

## Usage

Open **Settings → Plugins → Settings Transfer**.

### Export settings

On the host you're copying from, open **Export**.
Untick any plugin you want to leave out, then select **Export**.
Select **Copy** to put the result on the clipboard, or **Save** to write it to a file on the host.

### Import settings

On the other host, open **Import**.
Paste the export, or copy the saved file over and select **Load**.
Select **Preview** to see what changes for each plugin.
Untick a plugin, or a single setting, to keep this host's value, then select **Apply**.

Settings that point at something on one machine, such as Auto Archive's project filter or a folder path, are copied as they are.
Check them after importing.

Device settings stay on the device and aren't transferred.

### Undo an import

Every import first backs up the settings of every plugin on the host.
Open **Backups**, select **Restore** on the backup from before the import, then select **Apply**.
A restore puts each plugin in the backup back exactly as it was.
A backup pasted into **Import** restores the same way, on any host.

Select **Back up now** to take a backup yourself.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Import mode | Merge | Merge overwrites the imported settings and keeps the rest. Replace replaces each plugin's settings as a whole. |
| Plugins not installed here | Skip them | Or write their settings now, so they apply once the plugin is installed. |
| Reload changed plugins | On | Reload each plugin an import changed, so it picks up its new settings. |
| Back up before applying | On | Back up every plugin's settings before an import or restore. |
| Backups to keep | 10 | Older backups are deleted. 0 keeps them all. |
| File on this host | `$PASEO_HOME/plugin-data/settings-transfer/export.json` | Where **Save** writes an export and **Load** reads one. |

## Troubleshooting

### A plugin's settings show as invalid after an import

The export came from a newer version of that plugin.
Update the plugin on this host, or restore the backup from before the import.

## Development

For development instructions, see the [root README](../../README.md#development).

Design decisions are in [docs/adr](docs/adr).
