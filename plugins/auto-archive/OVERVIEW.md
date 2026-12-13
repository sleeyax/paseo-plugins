Archives workspaces that have sat idle for a set number of days, so finished work that never merged leaves the sidebar on its own.
It fills a gap until Paseo can archive inactive workspaces itself.

## How it works

A workspace is idle since the last time its status changed, you sent it a message, or one of its agents changed.
With the defaults, only worktrees Paseo created with the status Done are archived, after 14 idle days.
Archiving such a worktree deletes its directory but keeps the branch; other workspaces are only hidden from the sidebar.

Some workspaces are never archived, whatever the settings say:

- one already being archived
- one with an agent that is working, waiting for an answer, or running background shells
- a worktree Paseo created that has uncommitted changes or commits no remote has, or whose git state can't be read

## Setup

Requires Paseo 0.16 or newer, and `git` on the daemon's `PATH`.
Nothing is archived until you turn on Auto-sweep or confirm a Preview sweep in the plugin's settings.

## Features

- Preview sweep lists the workspaces the saved settings would archive, and the others with the reason each one stays. Untick any to keep before archiving.
- Auto-sweep archives due workspaces on a timer, every 60 minutes by default.
- On Paseo 0.18 or newer, an auto-sweep that archives anything sends one notification naming the workspaces.
- Sidebar rows count down to the sweep that archives a workspace, such as "archives in 2d" or "archives in 12m", from a few days before.
- Pinned workspaces and those with the opt-out label, `keep` by default, are skipped. Command Center items add or remove that label.
- Settings choose the idle days, which workspace kinds and statuses are swept, more labels to skip, and which projects are swept.
- The settings list the most recently archived workspaces.

## Data and limitations

The plugin runs `git status` and `git rev-list` in the worktrees it checks, without fetching.
It keeps the list of recent archives in `plugin-data/auto-archive/archived.json` under Paseo's home directory, and by default writes the archive time into each archived workspace's metadata.
Apart from the notifications Paseo delivers for it, it sends nothing off the host.

It can't see Claude's scheduled tasks (`/loop` and cron wakeups), so pin or label a workspace that only wakes up on a schedule.
After the daemon restarts, sweeps resume once an app connects to the host or an agent finishes a turn.

See the [README](https://github.com/sleeyax/paseo-plugins/tree/main/plugins/auto-archive#readme) for every setting.
