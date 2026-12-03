/* Template file (see TEMPLATE.md). */

import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { parseAppConfig, touchesUi } from "../../tools/app-config.ts";
import {
  drift,
  failing,
  parseLock,
  parseManifest,
  sha256,
} from "../../tools/template.ts";

const lock = parseLock({
  source: "anwyho/metronome",
  commit: "abcdef0123",
  files: { "a.ts": sha256("a"), "b.ts": sha256("b"), "c.ts": sha256("c") },
  deviations: { "c.ts": "This app serves under Vite, so the build differs." },
});

describe("drift", () => {
  it("passes when every copy matches", () => {
    const f = drift(lock, {
      "a.ts": sha256("a"),
      "b.ts": sha256("b"),
      "c.ts": sha256("local c"),
    });
    assert.deepEqual(failing(f), []);
    assert.deepEqual(
      f.map((x) => x.state),
      ["same", "same", "deviation"],
    );
  });
  it("names a drifted file and how to fix it", () => {
    const bad = failing(
      drift(lock, {
        "a.ts": sha256("edited"),
        "b.ts": sha256("b"),
        "c.ts": "x",
      }),
    );
    assert.equal(bad.length, 1);
    assert.equal(bad[0]?.state, "drifted");
    assert.match(
      bad[0]?.message ?? "",
      /a\.ts differs[\s\S]*template repo[\s\S]*deviations/,
    );
  });
  it("names a missing file", () => {
    const bad = failing(
      drift(lock, { "a.ts": null, "b.ts": sha256("b"), "c.ts": "x" }),
    );
    assert.equal(bad[0]?.state, "missing");
  });
  it("flags a deviation that matches again, so it gets removed", () => {
    const bad = failing(
      drift(lock, {
        "a.ts": sha256("a"),
        "b.ts": sha256("b"),
        "c.ts": sha256("c"),
      }),
    );
    assert.equal(bad[0]?.state, "stale-deviation");
  });
  it("requires a real reason for a deviation", () => {
    const thin = parseLock({ ...lock, deviations: { "a.ts": "because" } });
    assert.equal(
      failing(
        drift(thin, { "a.ts": "x", "b.ts": sha256("b"), "c.ts": sha256("c") }),
      ).length,
      1,
    );
  });
  it("flags a deviation for a file the template does not have", () => {
    const extra = parseLock({
      ...lock,
      deviations: { "z.ts": "not a template file at all" },
    });
    const bad = failing(
      drift(extra, {
        "a.ts": sha256("a"),
        "b.ts": sha256("b"),
        "c.ts": sha256("c"),
      }),
    );
    assert.ok(bad.some((f) => f.path === "z.ts"));
  });
});

describe("parsers", () => {
  it("rejects a malformed manifest and lock with a fix", () => {
    assert.throws(() => parseManifest({}), /template\.json/);
    assert.throws(() => parseLock({ files: {} }), /template:sync/);
  });
  const base = {
    name: "App",
    insetsCss: "a.css",
    serve: "x {port}",
    path: "/",
    ready: "main",
    screens: [{ name: "home", path: "./" }],
    uiPaths: ["ui/"],
  };
  it("parses app.template.json and explains each bad field", () => {
    assert.equal(parseAppConfig(base).name, "App");
    assert.throws(
      () => parseAppConfig({ ...base, serve: "no port" }),
      /"serve"/,
    );
    assert.throws(() => parseAppConfig({ ...base, path: "app" }), /"path"/);
    assert.throws(() => parseAppConfig({ ...base, screens: [] }), /"screens"/);
    assert.throws(
      () => parseAppConfig({ ...base, touchTargetExempt: { ".x": "short" } }),
      /reason/,
    );
  });
  it("tells which changes touch the UI", () => {
    const c = parseAppConfig(base);
    assert.equal(touchesUi(c, ["docs/a.md", "ui/App.tsx"]), true);
    assert.equal(touchesUi(c, ["docs/a.md"]), false);
  });
});
