import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatSource } from "./installed.ts";

describe("formatSource", () => {
  it("prints each kind of source the way paseo plugin add takes it", () => {
    assert.equal(formatSource({ kind: "directory", path: "/srv/plugins/a" }), "/srv/plugins/a");
    assert.equal(formatSource({ kind: "git", remote: "https://github.com/me/repo.git", pluginPath: "." }), "git:https://github.com/me/repo.git");
    assert.equal(formatSource({ kind: "git", remote: "https://github.com/me/repo.git", pluginPath: "plugins/a" }), "git:https://github.com/me/repo.git:plugins/a");
    assert.equal(formatSource({ kind: "npm", packageName: "@me/a", pluginPath: "." }), "npm:@me/a");
  });

  it("uses the bare registry ID on the default registry, and the host elsewhere", () => {
    const git = { kind: "git", remote: "https://github.com/me/repo.git", pluginPath: "plugins/a" } as const;
    assert.equal(formatSource({ ...git, registry: { url: "https://plugins.paseo.sh", id: "me/a" } }), "me/a");
    assert.equal(formatSource({ ...git, registry: { url: "https://plugins.example.com/base", id: "me/a" } }), "plugins.example.com/me/a");
  });
});
