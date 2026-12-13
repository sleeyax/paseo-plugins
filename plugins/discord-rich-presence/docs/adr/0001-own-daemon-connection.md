# The server keeps its own connection to the daemon

A plugin server only gets a `paseo` handle inside an RPC call or a lifecycle hook, and no hook fires when the daemon starts.
Waiting for one would leave Discord blank until someone opens the panel or an agent does something.
So `server/daemon.ts` opens its own websocket from `contribute`, the way the CLI does, and subscribes to workspace and agent updates.

## Consequences

- The plugin resolves the daemon's address itself, and cannot dial a daemon that listens on a Unix socket or named pipe.
- It signs in with the local credential in `$PASEO_HOME/local-credential` when it dials the daemon in `$PASEO_HOME/paseo.pid`, and with `PASEO_PASSWORD` otherwise.
  A session signed in with the local credential survives a password set from the app, which closes every other connection.
- The connection must close in the contribution's cleanup, or a reload waits on it.
- `server/paseo-socket.ts` speaks the daemon's websocket protocol itself instead of depending on `@getpaseo/client`, which the daemon does not provide and which would make every install run pnpm.
  That protocol is not documented for plugins, so a Paseo release that changes the handshake or the list requests needs a fix here.
