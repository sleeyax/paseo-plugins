# The server keeps its own connection to the daemon

Superseded by [0003](0003-paseo-is-read-through-the-plugins-own-account.md).

A plugin server only gets a `paseo` handle inside an RPC call or a lifecycle hook, and no hook fires when the daemon starts.
Waiting for one would leave Discord blank until someone opens the panel or an agent does something.
So `server/daemon.ts` opens its own websocket from `contribute`, the way the CLI does, and subscribes to workspace and agent updates.

## Consequences

- The plugin resolves the daemon's address itself, the way the CLI does.
- Without `PASEO_HOST`, it dials the owner socket that the daemon in `$PASEO_HOME/paseo.pid` publishes (Paseo 0.22.0 and later), which admits it without a password.
  A daemon before 0.22.0 publishes none, and the plugin signs in there with the local credential in `$PASEO_HOME/local-credential`; any other daemon gets `PASEO_PASSWORD`.
  A session on the owner socket, or signed in with the local credential, survives a password set from the app, which closes every other connection.
- `globalThis.WebSocket` dials only TCP and `ws` is CommonJS, so `server/socket-websocket.ts` speaks the websocket framing over a Unix socket or named pipe itself.
- The connection must close in the contribution's cleanup, or a reload waits on it.
- `server/paseo-socket.ts` speaks the daemon's websocket protocol itself instead of depending on `@getpaseo/client`, which the daemon does not provide and which would make every install run pnpm.
  That protocol is not documented for plugins, so a Paseo release that changes the handshake or the list requests needs a fix here.
