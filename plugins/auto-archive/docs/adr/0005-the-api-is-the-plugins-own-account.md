# The Paseo API is the plugin's own account

The sweeper reads and archives through `server.paseo`, the plugin's own `plugin:auto-archive` account, which Paseo connects before `contribute` runs.
From Paseo 0.23.0 the `paseo` an RPC or subscription carries acts as the caller and closes once its handler returns, so a handle kept from one fails every sweep after it.
Sweeps are background work no caller is waiting on, which is what Paseo reserves `server.paseo` for.

## Consequences

- The plugin needs Paseo 0.23.0 or later.
- The sweep timer and the first evaluation start at load, so a host nobody opens the app on is still swept.
- Archives run with the owner's permissions, whoever pressed the button; the plugin's RPCs keep Paseo's owner-only default, so only the owner can press it.
