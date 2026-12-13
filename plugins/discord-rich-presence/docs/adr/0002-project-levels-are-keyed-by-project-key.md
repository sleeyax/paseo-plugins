# Per-project levels are keyed by projectKey

Per-project detail levels are stored under the project's `projectKey`, such as `remote:github.com/owner/repo`, which the daemon's project list returns and which is the same on every host for a project with a git remote.
Version 1 stored them under the project's root path, so on a host where the checkout lives elsewhere a hidden project matched nothing and its name showed on Discord.
A project without a remote gets a key scoped to its host, `host:<server ID>:<path>`, and a daemon that sends no key falls back to the root path; neither carries to another host, which is no worse than before.

Version 1 documents cannot be rewritten when they are read: `migrate` receives nothing but the stored values and runs before the server's own connection is up, and the server's settings handle can read but not write.
So `migrate` only raises the version, a project's level is looked up under its key and then under its root path, and the settings screen, which has the project list and can save, moves root-path entries to their keys when it opens.
Setting a project's level, from the screen or the Command Center, drops its root-path entry too, so going back to the default cannot leave the old level in force.

## Consequences

- The presence now depends on the project list for the keys: a snapshot whose project list fails is dropped like one whose workspace list fails, rather than rendered with root paths that would miss a level stored under a key.
- Until the settings screen is opened once after the update, the levels are still keyed by root path, and a copy taken before then does not carry to another host.
- Two checkouts of the same remote registered as separate projects share a key, and so share a level.
