import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUNDLE_FORMAT, parseBundle } from "./bundle.ts";

const text = (fields: Record<string, unknown>) => JSON.stringify({ format: BUNDLE_FORMAT, formatVersion: 2, kind: "export", createdAt: "", plugins: {}, ...fields });

describe("parseBundle", () => {
  it("reads both format versions", () => {
    assert.ok("bundle" in parseBundle(text({ formatVersion: 1 })));
    assert.ok("bundle" in parseBundle(text({ paseo: { labels: { plan: "sky" } } })));
  });

  it("asks for an update rather than call a newer export damaged", () => {
    assert.deepEqual(parseBundle(text({ formatVersion: 3 })), { error: "This export comes from a newer Settings Transfer. Update Settings Transfer on this host." });
  });

  it("refuses a label Paseo could not load", () => {
    const parsed = parseBundle(text({ paseo: { labels: { plan: "chartreuse" } } }));
    assert.ok("error" in parsed && parsed.error.includes("Not a label colour"));
    assert.ok("error" in parseBundle(text({ paseo: { labels: { "  ": "sky" } } })));
  });
});
