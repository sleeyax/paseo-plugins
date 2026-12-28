# The Paseo API comes from the first handler that carries one

Superseded by [0005](0005-the-api-is-the-plugins-own-account.md).

A plugin server only gets a `paseo` handle inside an RPC, a subscription or a lifecycle hook, and no hook fires when the daemon starts.
The plugin keeps the first handle it receives; the process has one, so every later handle is the same object.
The client subscribes to the plugin's state as soon as it loads, which hands the handle over whenever an app connects, and two hooks cover a host where agents run without an app open.

discord-rich-presence opens its own websocket instead (its ADR 0001), because Discord must update without anyone opening the app.
Auto Archive counts in days, so waiting for the first app connection after a restart costs little, and an own connection would fail on a daemon that listens on a Unix socket.

## Consequences

- After a daemon restart nothing is swept until an app connects or an agent finishes a turn.
- Should Paseo pass the API to `contribute`, the capture goes and the timer starts at load.
