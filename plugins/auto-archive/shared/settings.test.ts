import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterKeyOf, isListed, withProjectKeys } from "./settings.ts";

const project = { projectId: "prj_1", projectKey: "remote:github.com/owner/repo" };

describe("project filter keys", () => {
  it("keys a project by its projectKey, or by its ID when the daemon sends none", () => {
    assert.equal(filterKeyOf(project), "remote:github.com/owner/repo");
    assert.equal(filterKeyOf({ projectId: "prj_1" }), "prj_1");
    assert.equal(filterKeyOf({ projectId: "prj_1", projectKey: null }), "prj_1");
  });

  it("lists a project under its key and under the ID a version 1 document stored", () => {
    assert.equal(isListed({ "remote:github.com/owner/repo": "repo" }, project), true);
    assert.equal(isListed({ prj_1: "repo" }, project), true);
    assert.equal(isListed({ prj_2: "other" }, project), false);
  });

  it("moves entries keyed by a known project's ID to its key", () => {
    assert.deepEqual(withProjectKeys({ prj_1: "repo", prj_gone: "gone" }, [project]), {
      "remote:github.com/owner/repo": "repo",
      prj_gone: "gone",
    });
  });

  it("keeps the entry already under the key when both exist", () => {
    assert.deepEqual(withProjectKeys({ prj_1: "old", "remote:github.com/owner/repo": "repo" }, [project]), {
      "remote:github.com/owner/repo": "repo",
    });
  });

  it("returns the same object when nothing moves", () => {
    const projects = { "remote:github.com/owner/repo": "repo" };
    assert.equal(withProjectKeys(projects, [project]), projects);
    const keyless = { prj_1: "repo" };
    assert.equal(withProjectKeys(keyless, [{ projectId: "prj_1" }]), keyless);
  });
});
