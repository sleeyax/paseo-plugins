# Paseo is read through the plugin's own account

`server/daemon.ts` reads workspaces, agents and projects through `server.paseo`, the plugin's own `plugin:discord-rich-presence` account.
Paseo connects it before `contribute` runs, so Discord updates from the moment the plugin loads, without anyone opening the panel.
That was the reason ADR 0001 opened a websocket of its own; from Paseo 0.23.0 the plugin gets the same without one.

## Consequences

- The plugin needs Paseo 0.23.0 or later.
- It reads only the daemon it runs in, whatever `PASEO_HOST` says.
- The connection is the plugin process's own, so a password set from the app, or access control turned on, does not close it.
- The account has the owner's permissions, so on a host shared with collaborators the presence counts their workspaces too.
