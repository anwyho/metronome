/* Template file (see TEMPLATE.md). */

import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { bashDecision } from "../../tools/agent-hook.ts";

describe("bashDecision", () => {
  for (const cmd of [
    "git commit --no-verify -m x",
    "git commit -n -m x",
    "git commit -nm x",
    "git commit -anm x",
    "git commit --no-verif -m x",
    "git commit --no-verify=true -m x",
    "git -C ../repo commit --no-verify -m x",
    "npm test && git commit -n -m x",
    "git merge --no-verify feature",
    "git push --no-veri",
    "git push --force",
    "git push --forc",
    "git push -f origin main",
    "git push --force-with-lease",
    "git push --force-if-inc",
    "git push origin +main",
    "git config core.hooksPath /dev/null",
    "git config core.HOOKSPATH /dev/null",
    "git config --unset core.hooksPath",
    "git -c core.hooksPath=/dev/null commit -m x",
    "HUSKY=0 git commit -m x",
  ]) {
    it(`denies ${cmd}, with a fix`, () => {
      const d = bashDecision(cmd);
      assert.equal(d.kind, "deny");
      if (d.kind === "deny") assert.ok(d.reason.length > 20, d.reason);
    });
  }

  for (const cmd of [
    "git commit -m 'Add -n flag docs'",
    'git commit -m "Never use --no-verify"',
    "git commit -m x",
    "git commit --amend --no-edit",
    "git push origin feature",
    "git push",
    "git push --follow-tags",
    "git config --get core.hooksPath",
    "git config core.hooksPath",
    "npm run prepare",
    "git status",
    "grep -rn force src/",
  ]) {
    it(`allows ${cmd}`, () => {
      assert.equal(bashDecision(cmd).kind, "allow");
    });
  }
});
