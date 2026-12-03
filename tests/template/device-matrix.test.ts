/* Template file (see TEMPLATE.md). The device matrix is a floor. This test
   pins the required profiles and modes, checks that every number has a
   source, and keeps the manual checklist (docs/device-test.md) in step. To
   change REQUIRED, change it in the template repo; the commit needs a
   Guardrail-Change: trailer that says why. */

import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { DEVICES, MODES } from "../e2e/devices.ts";

const REQUIRED = [
  "macos",
  "iphone-13-mini",
  "iphone-18-pro",
  "iphone-duo-outer",
  "iphone-duo-inner",
] as const;

const CHECKLIST = readFileSync(
  new URL("../../docs/device-test.md", import.meta.url),
  "utf8",
);

describe("device matrix", () => {
  it("covers every required profile", () => {
    const ids = DEVICES.map((d) => d.id);
    for (const id of REQUIRED) {
      assert.ok(
        ids.includes(id),
        `tests/e2e/devices.ts is missing the required profile "${id}". Add it back.`,
      );
    }
  });

  it("has unique ids and both modes for every profile", () => {
    const ids = DEVICES.map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate profile id");
    assert.deepEqual([...MODES].sort(), ["browser", "installed"]);
  });

  it("gives every viewport sane numbers and a source", () => {
    for (const d of DEVICES) {
      for (const mode of MODES) {
        const v = d.modes[mode];
        const where = `${d.id}:${mode}`;
        assert.ok(
          v.width >= 320 && v.height >= 400,
          `${where}: implausible size`,
        );
        assert.ok(
          v.insetTop + v.insetBottom < v.height / 2,
          `${where}: insets too large`,
        );
        assert.ok(
          v.source.length > 10,
          `${where}: say where the numbers came from`,
        );
      }
      assert.equal(
        d.modes.browser.insetTop,
        0,
        `${d.id}: a tab never gets the safe areas`,
      );
      assert.ok(
        d.modes.browser.height <= d.modes.installed.height,
        `${d.id}: a tab is never taller than the installed app`,
      );
    }
  });

  it("runs Apple profiles on WebKit, the engine behind Safari", () => {
    for (const d of DEVICES) {
      if (d.id.startsWith("iphone") || d.id === "macos") {
        assert.equal(d.engine, "webkit", `${d.id} must run on webkit`);
      }
    }
  });

  it("lists every profile and mode in the manual checklist", () => {
    for (const d of DEVICES) {
      for (const mode of MODES) {
        assert.ok(
          CHECKLIST.includes(`\`${d.id}:${mode}\``),
          `docs/device-test.md has no row for \`${d.id}:${mode}\`. Add one to the matrix table.`,
        );
      }
    }
  });

  it("marks every estimate in the checklist, so someone measures it", () => {
    for (const d of DEVICES) {
      for (const mode of MODES) {
        if (d.modes[mode].confidence !== "estimate") continue;
        const row =
          CHECKLIST.split("\n").find((l) =>
            l.includes(`\`${d.id}:${mode}\``),
          ) ?? "";
        assert.match(
          row,
          /estimate/i,
          `docs/device-test.md: mark the \`${d.id}:${mode}\` row as an estimate`,
        );
      }
    }
  });
});
