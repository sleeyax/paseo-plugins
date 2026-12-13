# The project filter is keyed by projectKey

The project filter stores each ticked project under its `projectKey`, such as `remote:github.com/owner/repo`, which `paseo.projects.list()` returns and which is the same on every host for a project with a git remote.
Project IDs, which version 1 stored, are random per host, so a filter copied to another host matched nothing, and in "exclude" mode protected nothing.
A project without a remote gets a key scoped to its host, `host:<server ID>:<path>`, and a daemon that sends no key falls back to the project ID; neither carries to another host, which is no worse than before.

Version 1 documents cannot be rewritten when they are read: `migrate` receives no Paseo API and runs at the first read, before any handler has carried one in, and the server's settings handle can read but not write.
So `migrate` only raises the version, the sweeper matches a project under its key or its ID, and the settings screen, which can both list projects and save, moves ID entries to their keys when it opens.

## Consequences

- Until the settings screen is opened once after the update, the filter still holds project IDs, and a copy taken before then does not carry to another host.
- An entry keyed by the ID of a project the daemon has forgotten stays an ID; it still shows in the list so it can be unticked.
- The workspace list depends on the project list: a sweep fails when the project list does, rather than sweeping without the filter.
