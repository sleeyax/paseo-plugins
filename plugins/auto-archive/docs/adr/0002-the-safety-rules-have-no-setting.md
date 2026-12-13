# The safety rules have no setting

Every filter is a setting, except the rules that stop a workspace from being archived while work is at stake: an archive already in progress, an agent still busy, and, for a worktree Paseo created, uncommitted changes, commits no remote has, or a git state that can't be read.
`paseo.workspaces.archive()` deletes such a worktree without the confirmation the app shows, and Paseo's undo brings back the workspace but not the files.
Since Paseo 0.19.0 the daemon keeps a worktree with uncommitted changes and says so, but it still deletes one whose commits no remote has, older daemons delete both, and a kept worktree still leaves the workspace archived.

When the user confirms a preview, only these rules are checked again, right before each archive.
The settings are not, because the user has just chosen from a list the settings produced; an agent, though, can wake up and write files while the preview is open.

## Consequences

- A worktree whose branch was squash-merged and deleted from the remote looks unpushed forever and is never archived; Paseo's own archive-after-merge setting covers those.
- A repository with no remote at all never has its Paseo worktrees archived.
