# Settings are exported as they are

An export carries each plugin's settings documents unchanged.
Settings Transfer keeps no list of settings to leave out, has no flags a plugin could set, and does not translate project IDs or paths between hosts.
Leaving something out happens when importing: the preview lists every changed setting with a checkbox.

The alternative was a policy each plugin declares in its manifest, with exclude and confirm lists and paths to settings that hold project IDs, plus a user-editable list on top.
For most settings, copying them unchanged is what the user wants, and the policy machinery would have served an edge case at the cost of a format every plugin had to learn.

## Consequences

- A setting that is only meaningful on one machine, such as a project ID or an absolute path, arrives unchanged; making it portable is the owning plugin's job ([#199](https://github.com/sleeyax/paseo-plugins/issues/199), [#200](https://github.com/sleeyax/paseo-plugins/issues/200)).
- A switch that is off on the target, such as Auto Archive's auto-sweep, is switched on by an import that carries it on, unless the user unticks it in the preview.
