/* Template file (see TEMPLATE.md). Repo rules that a linter or a type checker
   does not cover. Each rule is a pure function from one file to its
   violations, and tests/template/guard.test.ts proves each one fires. A rule
   with no test can be "fixed" by weakening it.

     node tools/guard.ts                    check every tracked and new file
     node tools/guard.ts a.ts b.css         check only these files
     node tools/guard.ts --commit-msg FILE  check a commit message (commit-msg hook)

   Every message says what is wrong and how to fix it. Zero dependencies;
   Node 22.18+ runs it directly (type stripping). */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { appConfig, type AppConfig } from "./app-config.ts";

export interface Violation {
  readonly path: string;
  readonly line: number;
  readonly rule: string;
  readonly message: string;
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

export type Rule = (file: SourceFile, config: AppConfig) => Violation[];

const CODE = /\.(ts|tsx|mts|mjs|js|svelte)$/;
const SELF = new Set(["tools/guard.ts", "tools/app-config.ts"]);

/** Every match of `pattern` in the file, as a violation on its line. */
function matches(
  file: SourceFile,
  pattern: RegExp,
  rule: string,
  message: string,
): Violation[] {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  const out: Violation[] = [];
  for (const m of file.text.matchAll(new RegExp(pattern.source, flags))) {
    const line = file.text.slice(0, m.index).split("\n").length;
    out.push({ path: file.path, line, rule, message });
  }
  return out;
}

/* ---------- rules ---------- */

/** Checks are never switched off in place. */
export const noSuppressions: Rule = (file) => {
  if (!CODE.test(file.path) || SELF.has(file.path)) return [];
  return [
    ...matches(
      file,
      /eslint-disable/,
      "no-suppressions",
      "eslint-disable is not allowed. Fix the code. If the rule itself is wrong for this repo, change it in the lint config and say why in a Guardrail-Change: trailer.",
    ),
    ...matches(
      file,
      /@ts-(ignore|nocheck)\b/,
      "no-suppressions",
      "@ts-ignore and @ts-nocheck are not allowed. Fix the type. If a library type is wrong, use @ts-expect-error with a reason.",
    ),
    ...matches(
      file,
      /\b(v8|c8|istanbul) ignore\b/,
      "no-suppressions",
      "Coverage-ignore comments are not allowed. Test the branch, or delete it if it cannot run.",
    ),
  ];
};

/** No focused tests, and no skips without a reason. */
export const noFocusedTests: Rule = (file) => {
  if (!file.path.startsWith("tests/") || !CODE.test(file.path)) return [];
  const out = matches(
    file,
    /\b(describe|it|test)\.only\s*\(|\{\s*only:\s*true/,
    "no-focused-tests",
    ".only runs one test and silently drops the rest. Remove it.",
  );
  if (file.path.startsWith("tests/e2e/")) {
    /* Playwright: test.skip(condition, "reason"). */
    const all = matches(file, /\btest\.(skip|fixme)\s*\(/, "", "");
    const reasoned = matches(
      file,
      /\btest\.skip\(\s*[^,()]+(\([^()]*\))?[^,()]*,\s*["'`]/,
      "",
      "",
    );
    for (const v of all.slice(reasoned.length)) {
      out.push({
        ...v,
        rule: "no-focused-tests",
        message:
          'An e2e skip needs a condition and a reason: test.skip(cond, "why"). test.fixme is not allowed.',
      });
    }
  } else {
    out.push(
      ...matches(
        file,
        /\b(describe|it|test)\.(skip|todo|fails)\s*\(|\bx(it|describe)\s*\(|\{\s*(skip|todo):\s*true/,
        "no-focused-tests",
        "Skipped tests are not allowed outside e2e. Fix the test or delete it.",
      ),
    );
  }
  return out;
};

/** Safe areas are read once, as --inset-* on :root in the app's insets
    stylesheet. The e2e specs emulate a notch by setting those variables, so a
    direct env() read elsewhere would never see the emulation. */
export const safeAreaThroughVars: Rule = (file, config) => {
  if (!/\.(css|svelte|tsx?|html)$/.test(file.path)) return [];
  if (SELF.has(file.path) || file.path.startsWith("tests/")) return [];
  if (file.path === config.insetsCss) {
    const missing = ["top", "bottom", "left", "right"].filter(
      (side) =>
        !new RegExp(
          `:root\\s*\\{[^}]*--inset-${side}:\\s*env\\(safe-area-inset-${side}`,
        ).test(file.text),
    );
    return missing.length === 0
      ? []
      : [
          {
            path: file.path,
            line: 1,
            rule: "safe-area-through-vars",
            message: `Define ${missing.map((s) => `--inset-${s}`).join(", ")} on :root, e.g. ":root { --inset-top: env(safe-area-inset-top, 0px); }". The e2e device matrix sets these to emulate a notch.`,
          },
        ];
  }
  return matches(
    file,
    /env\(\s*safe-area-inset/,
    "safe-area-through-vars",
    `Read safe areas as var(--inset-top|bottom|left|right), defined on :root in ${config.insetsCss}. The e2e device matrix emulates insets through those variables.`,
  );
};

/** Exact dependency versions, and the scripts every template app provides. */
export const packageContract: Rule = (file) => {
  if (file.path !== "package.json") return [];
  const pkg = JSON.parse(file.text) as Record<string, unknown>;
  const lineOf = (needle: string) =>
    file.text.split("\n").findIndex((l) => l.includes(needle)) + 1;
  const out: Violation[] = [];
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ]) {
    const deps = (pkg[field] ?? {}) as Record<string, string>;
    for (const [name, range] of Object.entries(deps)) {
      if (/^\d+\.\d+\.\d+$/.test(range)) continue;
      out.push({
        path: file.path,
        line: lineOf(`"${name}"`),
        rule: "package-contract",
        message: `${name}@"${range}" is a range. Pin it: npm install --save-exact ${name}@<version>.`,
      });
    }
  }
  const scripts = (pkg.scripts ?? {}) as Record<string, string>;
  const required: Record<string, string> = {
    prepare: "git config core.hooksPath .githooks",
    guard: "node tools/guard.ts && node tools/template.ts check",
    check: "type-check every program",
    "test:fast":
      "unit, property and template tests with coverage gates; runs at every commit",
    "test:e2e": "playwright test",
    verify: "everything CI runs; runs at every push",
  };
  for (const [name, what] of Object.entries(required)) {
    if (scripts[name] === undefined) {
      out.push({
        path: file.path,
        line: lineOf('"scripts"'),
        rule: "package-contract",
        message: `Add the "${name}" script (${what}). The git hooks and CI call it.`,
      });
    }
  }
  if (
    scripts.prepare !== undefined &&
    !scripts.prepare.includes("core.hooksPath .githooks")
  ) {
    out.push({
      path: file.path,
      line: lineOf('"prepare"'),
      rule: "package-contract",
      message:
        'The "prepare" script must run "git config core.hooksPath .githooks", so npm install turns the commit gate on.',
    });
  }
  return out;
};

/** e2e specs get their device from the matrix, never from a literal. */
export const viewportFromMatrix: Rule = (file) => {
  if (!file.path.startsWith("tests/e2e/") || !file.path.endsWith(".spec.ts"))
    return [];
  return [
    ...matches(
      file,
      /\bsetViewportSize\s*\(|\btest\.use\(\s*\{[^}]*viewport/,
      "viewport-from-matrix",
      "Specs do not set viewports. Every spec runs on every profile in tests/e2e/devices.ts. Add a profile there instead.",
    ),
    ...matches(
      file,
      /from\s+["']@playwright\/test["']/,
      "viewport-from-matrix",
      'Import test, expect and Page from "./fixtures", which knows the device profile.',
    ),
  ];
};

/** The app's AGENTS.md points agents at the template guidance. */
export const agentsLinksTemplate: Rule = (file) => {
  if (file.path !== "AGENTS.md" || file.text.includes("TEMPLATE.md")) return [];
  return [
    {
      path: file.path,
      line: 1,
      rule: "agents-links-template",
      message:
        "AGENTS.md must link TEMPLATE.md, which holds the PWA template's rules. Add a line near the top.",
    },
  ];
};

export const RULES: readonly Rule[] = [
  noSuppressions,
  noFocusedTests,
  safeAreaThroughVars,
  packageContract,
  viewportFromMatrix,
  agentsLinksTemplate,
];

export function check(
  files: readonly SourceFile[],
  config: AppConfig,
): Violation[] {
  return files.flatMap((f) => RULES.flatMap((rule) => rule(f, config)));
}

/* ---------- commit messages ---------- */

/** Files that define the guardrails. Changing one is allowed; doing it
    silently is not. */
export const GUARDRAILS: readonly RegExp[] = [
  /^\.githooks\//i,
  /^\.claude\/settings/i,
  /^\.github\//i,
  /^tools\/(guard|agent-hook|template|app-config)\.ts$/i,
  /^tests\/template\//i,
  /^tests\/e2e\/(devices|fixtures)\.ts$/i,
  /^(eslint|vite|vitest|playwright)\.config\.[cm]?[jt]s$/i,
  /^tsconfig[^/]*\.json$/i,
  /^(app\.template|template\.lock|template)\.json$/i,
  /^\.prettier(rc|ignore)/i,
];

export function isGuardrail(path: string): boolean {
  return GUARDRAILS.some((p) => p.test(path));
}

export function checkCommitMessage(
  message: string,
  staged: readonly string[],
): Violation[] {
  const touched = staged.filter(isGuardrail);
  if (touched.length === 0) return [];
  const body = message
    .split("\n")
    .filter((l) => !l.startsWith("#"))
    .join("\n");
  if (/^Guardrail-Change: \S.{9,}$/m.test(body)) return [];
  return [
    {
      path: "COMMIT_EDITMSG",
      line: 1,
      rule: "guardrail-change",
      message: `This commit changes guardrail files (${touched.join(", ")}). Add a trailer line to the message that says why, e.g.\n  Guardrail-Change: raise the e2e timeout; the device matrix doubled\nPrefer changes that make a check stricter or clearer. If a change makes a check weaker, say what replaces it.`,
    },
  ];
}

/** Names of dependencies in `after` that are not in `before` (package.json
    texts). */
export function addedDependencies(before: string, after: string): string[] {
  const deps = (text: string): Set<string> => {
    if (text === "") return new Set();
    const pkg = JSON.parse(text) as Record<
      string,
      Record<string, string> | undefined
    >;
    return new Set(
      ["dependencies", "devDependencies", "optionalDependencies"].flatMap((k) =>
        Object.keys(pkg[k] ?? {}),
      ),
    );
  };
  const had = deps(before);
  return [...deps(after)].filter((d) => !had.has(d)).sort();
}

/** A new dependency is a long-term cost. The commit says why it is worth it. */
export function checkNewDependencies(
  message: string,
  added: readonly string[],
): Violation[] {
  const body = message
    .split("\n")
    .filter((l) => !l.startsWith("#"))
    .join("\n");
  return added
    .filter(
      (name) =>
        !new RegExp(
          `^Dependency-Added: ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\S.{9,}$`,
          "m",
        ).test(body),
    )
    .map((name) => ({
      path: "COMMIT_EDITMSG",
      line: 1,
      rule: "dependency-added",
      message: `This commit adds the dependency ${name}. Add a trailer that says why it beats writing the code or using the platform, and what it costs (install size, native binaries, network at install), e.g.\n  Dependency-Added: ${name} — <why, and the cost>\nThe template prefers zero-dependency code; see TEMPLATE.md.`,
    }));
}

/* ---------- CLI ---------- */

function git(args: string[]): string[] {
  return execFileSync("git", args, { encoding: "utf8" })
    .split("\n")
    .filter((p) => p !== "");
}

function report(violations: readonly Violation[]): never {
  for (const v of violations)
    console.error(`${v.path}:${String(v.line)}  ${v.rule}  ${v.message}`);
  if (violations.length > 0) {
    console.error(
      `\nguard: ${String(violations.length)} violation(s). Rules: tools/guard.ts.`,
    );
    process.exit(1);
  }
  process.exit(0);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === "--commit-msg") {
    const message = readFileSync(args[1] ?? ".git/COMMIT_EDITMSG", "utf8");
    const staged = git(["diff", "--cached", "--name-only"]);
    const show = (rev: string): string => {
      try {
        return execFileSync("git", ["show", rev], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
      } catch {
        return "";
      }
    };
    const added = staged.includes("package.json")
      ? addedDependencies(show("HEAD:package.json"), show(":package.json"))
      : [];
    report([
      ...checkCommitMessage(message, staged),
      ...checkNewDependencies(message, added),
    ]);
  }
  let config: AppConfig;
  try {
    config = appConfig();
  } catch (e) {
    console.error(`guard: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
  const paths =
    args.length > 0
      ? args.filter((p) => existsSync(p))
      : git(["ls-files", "--cached", "--others", "--exclude-standard"]).filter(
          (p) => existsSync(p),
        );
  report(
    check(
      paths.map((path) => ({ path, text: readFileSync(path, "utf8") })),
      config,
    ),
  );
}
