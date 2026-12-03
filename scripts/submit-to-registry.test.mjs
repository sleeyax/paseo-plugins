import assert from "node:assert/strict";
import { test } from "node:test";
import { submitReleases } from "./submit-to-registry.mjs";

const CATEGORIES = [
  ["daemon-management", "Daemon management"],
  ["themes", "Themes"],
  ["providers", "Providers"],
  ["orchestration", "Orchestration"],
  ["git", "Git"],
  ["workspaces", "Workspaces"],
  ["sidebar", "Sidebar"],
  ["extras", "Extras"],
  ["utils", "Utils"],
].map(([slug, label]) => ({ slug, label }));

const AUTO_ARCHIVE = {
  artifact: { tag: "auto-archive-v0.1.1" },
  categories: ["workspaces", "sidebar"],
};

const MANIFESTS = {
  "auto-archive-v0.1.1": { name: "Auto Archive", requirements: { paseo: ">=0.16.0" } },
  "auto-archive-v0.2.0": { name: "Auto Archive", requirements: { paseo: ">=0.16.0" } },
  "quick-commands-v0.2.0": { name: "Quick Commands" },
};

function release(...plugins) {
  return Object.fromEntries([
    ["paths_released", JSON.stringify(plugins.map(([path]) => path))],
    ...plugins.map(([path, tag]) => [`${path}--tag_name`, tag]),
  ]);
}

function submit(outputs, { records = {}, manifests = {}, openTitles = [] } = {}) {
  const issues = [];
  submitReleases(outputs, {
    listedSlugs: () => Object.keys(records),
    record: (slug) => records[slug],
    categories: () => CATEGORIES,
    openTitles: () => openTitles,
    manifest: (ref) => manifests[ref],
    createIssue: (issue) => issues.push(issue),
  });
  return issues;
}

test("a release of a listed plugin opens a submission", () => {
  const issues = submit(release(["plugins/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "auto-archive": AUTO_ARCHIVE },
    manifests: MANIFESTS,
  });

  assert.deepEqual(issues, [
    {
      title: "Auto Archive",
      body: `### Source

https://github.com/sleeyax/paseo-plugins/tree/auto-archive-v0.2.0/plugins/auto-archive

### Categories

- [ ] Daemon management
- [ ] Themes
- [ ] Providers
- [ ] Orchestration
- [ ] Git
- [x] Workspaces
- [x] Sidebar
- [ ] Extras
- [ ] Utils

Update for the existing \`sleeyax/auto-archive\` listing, from \`auto-archive-v0.1.1\` to \`auto-archive-v0.2.0\`.
Changelog: https://github.com/sleeyax/paseo-plugins/blob/auto-archive-v0.2.0/plugins/auto-archive/CHANGELOG.md
`,
    },
  ]);
});

test("a release of an unlisted plugin opens nothing", () => {
  const issues = submit(release(["plugins/quick-commands", "quick-commands-v0.2.0"]), {
    records: { "auto-archive": AUTO_ARCHIVE },
    manifests: MANIFESTS,
  });

  assert.deepEqual(issues, []);
});

test("a release of an app named like a listed plugin opens nothing", () => {
  const issues = submit(release(["apps/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "apps/auto-archive": AUTO_ARCHIVE, "auto-archive": AUTO_ARCHIVE },
    manifests: MANIFESTS,
  });

  assert.deepEqual(issues, []);
});

test("a second release while a submission is still open opens nothing", () => {
  const issues = submit(release(["plugins/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "auto-archive": AUTO_ARCHIVE },
    manifests: MANIFESTS,
    openTitles: ["Auto Archive"],
  });

  assert.deepEqual(issues, []);
});

test("categories are ticked in the record's order", () => {
  const [issue] = submit(release(["plugins/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "auto-archive": { ...AUTO_ARCHIVE, categories: ["utils", "git"] } },
    manifests: MANIFESTS,
  });

  assert.deepEqual(issue.body.match(/(?<=- \[x\] ).+/g), ["Utils", "Git"]);
  assert.equal(issue.body.match(/- \[[x ]\] /g).length, 9);
});

function bodyWhenMinimumMoves(from, to) {
  const [issue] = submit(release(["plugins/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "auto-archive": AUTO_ARCHIVE },
    manifests: {
      "auto-archive-v0.1.1": { name: "Auto Archive", requirements: from && { paseo: from } },
      "auto-archive-v0.2.0": { name: "Auto Archive", requirements: to && { paseo: to } },
    },
  });
  return issue.body;
}

test("a raised minimum Paseo version is noted above the changelog", () => {
  assert.match(
    bodyWhenMinimumMoves(">=0.9.0", ">=0.16.0"),
    /to `auto-archive-v0\.2\.0`\.\nThis release requires Paseo 0\.16\.0 or newer, up from 0\.9\.0\.\nChangelog: /,
  );
});

test("a minimum Paseo version that is new to the manifest is noted without the old one", () => {
  assert.match(
    bodyWhenMinimumMoves(undefined, ">=0.16.0"),
    /\nThis release requires Paseo 0\.16\.0 or newer\.\nChangelog: /,
  );
});

test("a minimum Paseo version that was lowered or dropped is not noted", () => {
  assert.doesNotMatch(bodyWhenMinimumMoves(">=0.16.0", ">=0.9.0"), /requires Paseo/);
  assert.doesNotMatch(bodyWhenMinimumMoves(">=0.16.0", undefined), /requires Paseo/);
});

test("a listing pinned without a tag is updated from its commit", () => {
  const commit = "73a00ff48d8e64cf7368f071f52571a7f603cede";
  const [issue] = submit(release(["plugins/auto-archive", "auto-archive-v0.2.0"]), {
    records: { "auto-archive": { ...AUTO_ARCHIVE, artifact: { commit } } },
    manifests: { ...MANIFESTS, [commit]: { name: "Auto Archive", requirements: { paseo: ">=0.16.0" } } },
  });

  assert.match(issue.body, /from `73a00ff48d8e64cf7368f071f52571a7f603cede` to `auto-archive-v0\.2\.0`/);
});
