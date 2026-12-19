# Auto Archive

Archives workspaces that have sat idle for a set number of days, so finished work that never merged leaves the sidebar on its own.
It fills a gap until Paseo can archive inactive workspaces itself ([getpaseo/paseo#7605](https://github.com/getpaseo/paseo/discussions/7605)); once it can, use that setting instead.

## Screenshots

![Auto-sweep and Preview sweep at the top of the settings](./docs/screenshots/settings.png)

![Sidebar rows counting down to their archive](./docs/screenshots/sidebar.png)

![Preview sweep listing the idle workspaces it would archive](./docs/screenshots/preview.png)

![The workspaces a sweep keeps, each with the reason it stays](./docs/screenshots/not-archived.png)

![Recently archived workspaces in the settings](./docs/screenshots/history.png)

## Installation

Requires:

- Paseo 0.16 or newer
- `git` on the daemon's `PATH`

```sh
paseo plugin add github:sleeyax/paseo-plugins:plugins/auto-archive
```

Also available as `sleeyax/auto-archive` on [Paseo Community Plugins](https://paseo.sh/plugins).
You can also install it from **Settings → Host → Plugins → Browse**.

Update with `paseo plugin update auto-archive`.
To install from source, see the [root README](../../README.md#from-source).

Nothing is archived until you turn on **Auto-sweep** or confirm a **Preview sweep**.

## Usage

Open **Settings → Plugins → Auto Archive**.

### Preview and archive now

Select **Preview** under **Sweep now**.
It lists the workspaces the saved settings would archive, and the others with the reason each one stays.
Untick any you want to keep, then select **Archive**.

Use it to check your settings before turning on auto-sweep.

### Turn on auto-sweep

Turn on **Auto-sweep**.
The first sweep runs one interval later, 60 minutes by default, and then every interval after that.
Turning it on does not sweep right away; use **Preview** for that.

While auto-sweep is on, sidebar rows count down to the sweep that archives a workspace, such as **archives in 2d** or **archives in 12m**, from a few days before.
Hide the badge from the sidebar's **Show** menu, or set **Warn this many days ahead** to 0.

On Paseo 0.18 or newer, an auto-sweep that archives anything sends one notification naming the workspaces.
Turn off **Notify** to stop them.
A **Preview sweep** never notifies.

### What counts as idle

A workspace is idle since the last time its status changed, you sent it a message, or one of its agents changed.
With the defaults, only worktrees Paseo created with the status **Done** are swept, after 14 idle days.

Some workspaces are never archived, whatever the settings say:

- one already being archived
- one with an agent that is working, waiting for an answer, or running background shells
- a worktree Paseo created that has uncommitted changes or commits no remote has, or whose git state can't be read
- on Paseo 0.22 or newer, one that Paseo or another plugin warns about when it is archived; the sweep's result gives the warnings

Archiving a worktree Paseo created deletes its directory but keeps the branch.
If Paseo keeps the directory anyway, for example because a teardown script left uncommitted changes, the sweep's result says where.
Other workspaces are only hidden from the sidebar.

### Keep a workspace

Pin it, or add the opt-out label, `keep` by default.
From the Command Center, **Auto Archive: never archive this workspace** adds that label to the current workspace, and **Auto Archive: allow archiving this workspace** removes it.

The plugin can't see Claude's scheduled tasks (`/loop` and cron wakeups).
Pin or label a workspace that only wakes up on a schedule, or it may be archived between runs.

### Find an archived workspace

The settings screen lists the most recently archived workspaces.
Command Center search includes archived workspaces, so you can find one there and restore it.
Each archived workspace also carries `auto-archive.archivedAt` and `auto-archive.idleDays` in its metadata.
`paseo plugin logs auto-archive` shows each archive and why other workspaces were skipped.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Auto-sweep | Off | Archive due workspaces on a timer. |
| Days idle before archiving | 14 | How long a workspace must be idle. |
| Check for idle workspaces every (minutes) | 60 | How often auto-sweep runs. |
| Notify | On | Send a notification when auto-sweep archives workspaces. Paseo 0.18 or newer. |
| Workspaces swept | Worktrees Paseo created | Also: other worktrees, main checkouts, folders without git. |
| Status | Done | Also: needs attention, needs input, failed. |
| Background workspaces | Off | Include workspaces created for helper agents. |
| Skip pinned workspaces | On | Never archive a pinned workspace. |
| Opt-out label | `keep` | Never archive a workspace with this label. |
| Also skip these labels | None | More labels that keep a workspace. |
| Projects swept | All | Sweep all projects except the ticked ones, or only the ticked ones. A ticked project with a git remote stays ticked when the settings are copied to another host. |
| Check git on every git workspace | Off | Also skip other git workspaces with uncommitted or unpushed work. |
| Warn this many days ahead | 3 | When the sidebar badge appears. |
| Stamp archived workspaces | On | Write the archive time into the workspace's metadata. |
| Workspaces kept in the list | 50 | How many recent archives the settings screen lists. |

## Troubleshooting

### Nothing is swept after the daemon restarts

The plugin can only reach Paseo once an app connects to the host or an agent finishes a turn.
Open the app on any device to start the timer.

## Development

For development instructions, see the [root README](../../README.md#development).

Design decisions are in [docs/adr](docs/adr).
