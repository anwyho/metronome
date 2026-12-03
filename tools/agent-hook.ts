/* Template file (see TEMPLATE.md). Claude Code hooks, wired in
   .claude/settings.json. They behave like lints: a rule fails, the message
   says what to do instead, and the agent carries on. They never stop the
   agent to ask the user.

     node tools/agent-hook.ts pre-bash    PreToolUse(Bash): deny gate bypass and force push
     node tools/agent-hook.ts post-edit   PostToolUse(Edit|Write): format the file, guard it

   Hook contract (code.claude.com/docs/en/hooks): input JSON on stdin; exit 2
   blocks (PreToolUse) or reports (PostToolUse) with stderr shown to the
   agent. The decision is a pure function, tested in
   tests/template/agent-hook.test.ts. */

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative } from "node:path";

export type Decision =
  | { readonly kind: "allow" }
  | { readonly kind: "deny"; readonly reason: string };

const ALLOW: Decision = { kind: "allow" };

/** Splits a shell line into simple commands. Quoted text is an argument (a
    commit message), never a flag. */
function commands(line: string): string[][] {
  const unquoted = line.replace(/'[^']*'|"[^"]*"/g, "ARG");
  return unquoted.split(/&&|\|\||;|\||\n/).map((part) =>
    part
      .trim()
      .split(/\s+/)
      .filter((w) => w !== ""),
  );
}

function gitSub(
  words: readonly string[],
): { sub: string; rest: string[] } | null {
  const i = words.indexOf("git");
  if (i === -1) return null;
  let j = i + 1;
  /* Skip global options: git -C dir, git -c k=v. */
  while (j < words.length && (words[j] ?? "").startsWith("-")) {
    j += words[j] === "-C" || words[j] === "-c" ? 2 : 1;
  }
  const sub = words[j];
  return sub === undefined ? null : { sub, rest: words.slice(j + 1) };
}

/** --no-verify, or any abbreviation git accepts (--no-veri, --no-verify=x). */
function noVerify(word: string): boolean {
  const flag = word.split("=")[0] ?? "";
  return flag.length >= 6 && "--no-verify".startsWith(flag);
}

const FORCE = ["--force", "--force-with-lease", "--force-if-includes"];

/** --force and friends, or any abbreviation git accepts. "--fo" is ambiguous
    with --follow-tags, so git needs "--for" at least. */
function forceFlag(word: string): boolean {
  const flag = word.split("=")[0] ?? "";
  return flag.length >= 5 && FORCE.some((f) => f.startsWith(flag));
}

export function bashDecision(line: string): Decision {
  /* Git config keys ignore case. Reading the value is fine. */
  const hooksPath = /\bcore\.hookspath\b/i;
  if (hooksPath.test(line)) {
    const setsIt = commands(line).some((w) => {
      const git = gitSub(w);
      if (git === null) return false;
      if (git.sub !== "config") return w.some((x) => hooksPath.test(x));
      const args = git.rest.filter(
        (x) => !x.startsWith("--") || x === "--unset",
      );
      return git.rest.includes("--unset") || args.length >= 2;
    });
    if (setsIt) {
      return {
        kind: "deny",
        reason:
          "Do not change core.hooksPath: it switches off the commit gate. To restore it, run: npm run prepare.",
      };
    }
  }
  if (/\b(HUSKY|SKIP_HOOKS|SKIP)=/.test(line)) {
    return {
      kind: "deny",
      reason:
        "Do not skip the git hooks. Run the command without it and fix what the hook reports.",
    };
  }
  for (const words of commands(line)) {
    const git = gitSub(words);
    if (git === null) continue;
    const { sub, rest } = git;
    if (
      sub === "commit" &&
      rest.some((w) => noVerify(w) || /^-[a-zA-Z]*n[a-zA-Z]*$/.test(w))
    ) {
      return {
        kind: "deny",
        reason:
          "git commit --no-verify (-n) skips the commit gate. Commit without it. Each failing step prints its fix; run that step's npm script to iterate faster.",
      };
    }
    if (
      ["merge", "am", "rebase", "cherry-pick", "push"].includes(sub) &&
      rest.some(noVerify)
    ) {
      return {
        kind: "deny",
        reason: `git ${sub} --no-verify skips the gate. Run it without the flag and fix what the hook reports.`,
      };
    }
    if (
      sub === "push" &&
      rest.some(
        (w) =>
          forceFlag(w) || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(w) || w.startsWith("+"),
      )
    ) {
      return {
        kind: "deny",
        reason:
          "Never force push. To undo a pushed commit, add a commit that reverts it (git revert). To catch up, merge.",
      };
    }
  }
  return ALLOW;
}

/* ---------- CLI ---------- */

interface HookInput {
  readonly tool_input?: {
    readonly command?: string;
    readonly file_path?: string;
  };
}

if (import.meta.main) {
  const event = process.argv[2];
  const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  }).trim();

  if (event === "pre-bash") {
    const decision = bashDecision(input.tool_input?.command ?? "");
    if (decision.kind === "deny") {
      process.stderr.write(`${decision.reason}\n`);
      process.exit(2);
    }
    process.exit(0);
  }

  if (event === "post-edit") {
    const file = relative(root, input.tool_input?.file_path ?? "");
    if (file === "" || file.startsWith("..")) process.exit(0);
    spawnSync(
      "npx",
      [
        "prettier",
        "--write",
        "--ignore-unknown",
        "--log-level",
        "silent",
        file,
      ],
      { cwd: root },
    );
    const guard = spawnSync("node", ["tools/guard.ts", file], {
      cwd: root,
      encoding: "utf8",
    });
    if (guard.status !== 0) {
      process.stderr.write(`${guard.stderr}${guard.stdout}`);
      process.exit(2);
    }
    process.exit(0);
  }

  process.stderr.write(
    `agent-hook: unknown event "${String(event)}". Use pre-bash or post-edit.\n`,
  );
  process.exit(1);
}
