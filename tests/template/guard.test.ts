/* Template file (see TEMPLATE.md). Every guard rule fires on bad input and
   stays quiet on good input. Strings that would trip the guard on this file
   are built with j(), so this file passes the guard itself. */

import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { parseAppConfig } from "../../tools/app-config.ts";
import {
  addedDependencies,
  agentsLinksTemplate,
  check,
  checkNewDependencies,
  checkCommitMessage,
  isGuardrail,
  noFocusedTests,
  noSuppressions,
  packageContract,
  safeAreaThroughVars,
  viewportFromMatrix,
} from "../../tools/guard.ts";

const j = (...parts: string[]) => parts.join("");
const f = (path: string, text: string) => ({ path, text });
const config = parseAppConfig({
  name: "App",
  insetsCss: "styles/app.css",
  serve: "serve {port}",
  path: "/",
  ready: "main",
  screens: [{ name: "home", path: "./" }],
  uiPaths: ["ui/"],
});
const run = (rule: typeof noSuppressions, path: string, text: string) =>
  rule(f(path, text), config);

describe("noSuppressions", () => {
  for (const comment of [
    j("// eslint", "-disable-next-line no-console"),
    j("/* eslint", "-disable */"),
    j("// @ts", "-ignore"),
    j("// @ts", "-nocheck"),
    j("/* v8", " ignore next */"),
    j("/* istanbul", " ignore else */"),
  ]) {
    it(`rejects ${comment}`, () => {
      const v = run(noSuppressions, "src/a.ts", `const a = 1;\n${comment}\n`);
      assert.equal(v.length, 1);
      assert.equal(v[0]?.line, 2);
      assert.match(v[0].message, /\./, "the message says what to do");
    });
  }
  it("allows a described @ts-expect-error", () => {
    assert.deepEqual(
      run(
        noSuppressions,
        "src/a.ts",
        j("// @ts", "-expect-error: lib.dom lacks it"),
      ),
      [],
    );
  });
  it("ignores non-code files", () => {
    assert.deepEqual(
      run(noSuppressions, "docs/a.md", j("eslint", "-disable")),
      [],
    );
  });
});

describe("noFocusedTests", () => {
  for (const call of [
    j("it", ".only("),
    j("describe", ".only("),
    j("test", ".only("),
  ]) {
    it(`rejects ${call} in any test`, () => {
      assert.equal(
        run(noFocusedTests, "tests/unit/a.test.ts", `${call}"x", () => {})`)
          .length,
        1,
      );
      assert.equal(
        run(noFocusedTests, "tests/e2e/a.spec.ts", `${call}"x", () => {})`)
          .length,
        1,
      );
    });
  }
  it("rejects node:test's only option", () => {
    assert.equal(
      run(
        noFocusedTests,
        "tests/a.test.ts",
        j("it('x', { on", "ly: true }, () => {})"),
      ).length,
      1,
    );
  });
  for (const call of [
    j("it", ".skip("),
    j("describe", ".skip("),
    j("it", ".todo("),
    j("x", "it("),
  ]) {
    it(`rejects ${call} outside e2e`, () => {
      assert.equal(
        run(noFocusedTests, "tests/unit/a.test.ts", `${call}"x", () => {})`)
          .length,
        1,
      );
    });
  }
  it("allows an e2e skip with a condition and a reason", () => {
    assert.deepEqual(
      run(
        noFocusedTests,
        "tests/e2e/a.spec.ts",
        j("test", '.skip(!run.profile.touch, "Pointer.");'),
      ),
      [],
    );
  });
  it("rejects a bare e2e skip and fixme", () => {
    assert.equal(
      run(
        noFocusedTests,
        "tests/e2e/a.spec.ts",
        j("test", '.skip("x", () => {})'),
      ).length,
      1,
    );
    assert.equal(
      run(
        noFocusedTests,
        "tests/e2e/a.spec.ts",
        j("test", '.fixme("x", () => {})'),
      ).length,
      1,
    );
  });
  it("ignores source files", () => {
    assert.deepEqual(run(noFocusedTests, "src/a.ts", j("it", ".only(")), []);
  });
});

describe("safeAreaThroughVars", () => {
  const direct = j("padding-top: env(", "safe-area-inset-top);");
  const defined = [
    ":root {",
    ...["top", "bottom", "left", "right"].map((s) =>
      j(`  --inset-${s}: env(`, `safe-area-inset-${s}, 0px);`),
    ),
    "}",
  ].join("\n");
  it("rejects a direct env() read outside the insets stylesheet", () => {
    assert.equal(
      run(safeAreaThroughVars, "ui/A.tsx", `<style>${direct}</style>`).length,
      1,
    );
  });
  it("accepts the four variables on :root in the insets stylesheet", () => {
    assert.deepEqual(run(safeAreaThroughVars, "styles/app.css", defined), []);
  });
  it("names each variable missing from :root", () => {
    const onShell = defined.replace(":root", ".shell");
    const v = run(safeAreaThroughVars, "styles/app.css", onShell);
    assert.equal(v.length, 1);
    assert.match(
      v[0]?.message ?? "",
      /--inset-top, --inset-bottom, --inset-left, --inset-right/,
    );
  });
  it("allows the variables everywhere", () => {
    assert.deepEqual(
      run(safeAreaThroughVars, "ui/A.tsx", "padding: var(--inset-top);"),
      [],
    );
  });
});

describe("packageContract", () => {
  const scripts = {
    prepare: "git config core.hooksPath .githooks",
    guard: "x",
    check: "x",
    "test:fast": "x",
    "test:e2e": "x",
    verify: "x",
  };
  const pkg = (
    deps: Record<string, string>,
    s: Record<string, string> = scripts,
  ) => JSON.stringify({ scripts: s, devDependencies: deps }, null, 2);
  for (const range of ["^1.2.3", "~1.2.3", "*", "latest", ">=1", "1.x"]) {
    it(`rejects the range ${range}`, () => {
      const v = run(
        packageContract,
        "package.json",
        pkg({ a: "1.0.0", b: range }),
      );
      assert.equal(v.length, 1);
      assert.match(v[0]?.message ?? "", /b@.*--save-exact/);
    });
  }
  it("accepts exact versions and the full script set", () => {
    assert.deepEqual(
      run(packageContract, "package.json", pkg({ a: "10.20.30" })),
      [],
    );
  });
  it("names each missing script", () => {
    const rest = Object.fromEntries(
      Object.entries(scripts).filter(([name]) => name !== "verify"),
    );
    const v = run(packageContract, "package.json", pkg({}, rest));
    assert.equal(v.length, 1);
    assert.match(v[0]?.message ?? "", /"verify"/);
  });
  it("requires prepare to turn the hooks on", () => {
    const v = run(
      packageContract,
      "package.json",
      pkg({}, { ...scripts, prepare: "echo hi" }),
    );
    assert.equal(v.length, 1);
  });
});

describe("viewportFromMatrix", () => {
  it("rejects a literal viewport and a direct Playwright import in a spec", () => {
    assert.equal(
      run(
        viewportFromMatrix,
        "tests/e2e/a.spec.ts",
        "await page.setViewportSize({ width: 1 })",
      ).length,
      1,
    );
    assert.equal(
      run(
        viewportFromMatrix,
        "tests/e2e/a.spec.ts",
        "test.use({ viewport: { width: 1 } })",
      ).length,
      1,
    );
    assert.equal(
      run(
        viewportFromMatrix,
        "tests/e2e/a.spec.ts",
        'import { test } from "@playwright/test";',
      ).length,
      1,
    );
  });
  it("allows the fixtures import, and Playwright in fixtures.ts", () => {
    assert.deepEqual(
      run(
        viewportFromMatrix,
        "tests/e2e/a.spec.ts",
        'import { test } from "./fixtures.ts";',
      ),
      [],
    );
    assert.deepEqual(
      run(
        viewportFromMatrix,
        "tests/e2e/fixtures.ts",
        'import { test } from "@playwright/test";',
      ),
      [],
    );
  });
});

describe("agentsLinksTemplate", () => {
  it("requires AGENTS.md to link TEMPLATE.md", () => {
    assert.equal(run(agentsLinksTemplate, "AGENTS.md", "# Agents").length, 1);
    assert.deepEqual(
      run(agentsLinksTemplate, "AGENTS.md", "See [TEMPLATE.md](TEMPLATE.md)."),
      [],
    );
  });
});

describe("checkCommitMessage", () => {
  it("passes a commit that touches no guardrail", () => {
    assert.deepEqual(checkCommitMessage("Fix a bug", ["ui/App.tsx"]), []);
  });
  it("requires a Guardrail-Change trailer when a guardrail file changes", () => {
    const v = checkCommitMessage("Tweak lint", [
      "eslint.config.js",
      "ui/App.tsx",
    ]);
    assert.equal(v.length, 1);
    assert.match(
      v[0]?.message ?? "",
      /eslint\.config\.js[\s\S]*Guardrail-Change:/,
    );
  });
  it("accepts a trailer with a reason, and ignores comment lines", () => {
    assert.deepEqual(
      checkCommitMessage(
        "Tweak\n\nGuardrail-Change: allow the new folder in lint",
        [".githooks/pre-commit"],
      ),
      [],
    );
    assert.equal(
      checkCommitMessage("Tweak\n# Guardrail-Change: commented out here", [
        "tsconfig.json",
      ]).length,
      1,
    );
    assert.equal(
      checkCommitMessage("Tweak\n\nGuardrail-Change: x", ["tsconfig.json"])
        .length,
      1,
    );
  });
  it("knows the guardrail files, in any case", () => {
    for (const p of [
      "eslint.config.js",
      "VITE.config.ts",
      "tsconfig.e2e.json",
      ".githooks/pre-push",
      ".github/workflows/ci.yml",
      "tools/guard.ts",
      "tests/template/x.test.ts",
      "tests/e2e/devices.ts",
      "app.template.json",
      "template.lock.json",
    ]) {
      assert.ok(isGuardrail(p), p);
    }
    for (const p of [
      "ui/App.tsx",
      "tests/e2e/layout.spec.ts",
      "docs/spec.md",
      "tools/build.mjs",
    ]) {
      assert.ok(!isGuardrail(p), p);
    }
  });
});

describe("check", () => {
  it("runs every rule and reports file and line", () => {
    const v = check([f("src/a.ts", j("\n// @ts", "-ignore"))], config);
    assert.equal(v.length, 1);
    assert.equal(v[0]?.path, "src/a.ts");
    assert.equal(v[0].line, 2);
    assert.equal(v[0].rule, "no-suppressions");
  });
});

describe("new dependencies", () => {
  const pkg = (dev: Record<string, string>) =>
    JSON.stringify({ devDependencies: dev });
  it("finds dependencies added between two package.json texts", () => {
    assert.deepEqual(
      addedDependencies(
        pkg({ a: "1.0.0" }),
        pkg({ a: "1.0.0", c: "1.0.0", b: "2.0.0" }),
      ),
      ["b", "c"],
    );
    assert.deepEqual(addedDependencies("", pkg({ a: "1.0.0" })), ["a"]);
    assert.deepEqual(
      addedDependencies(pkg({ a: "1.0.0" }), pkg({ a: "2.0.0" })),
      [],
    );
  });
  it("asks the commit to justify each new dependency", () => {
    const v = checkNewDependencies("Add tests", ["@playwright/test"]);
    assert.equal(v.length, 1);
    assert.match(v[0]?.message ?? "", /Dependency-Added: @playwright\/test/);
  });
  it("accepts a trailer with a reason for each one", () => {
    const msg =
      "Add e2e\n\nDependency-Added: @playwright/test — WebKit and Chromium in one runner; ~300 MB browsers, dev only";
    assert.deepEqual(checkNewDependencies(msg, ["@playwright/test"]), []);
    assert.equal(
      checkNewDependencies(msg, ["@playwright/test", "left-pad"]).length,
      1,
    );
  });
});
