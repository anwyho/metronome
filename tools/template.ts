/* Template file (see TEMPLATE.md). Keeps an app in step with the PWA
   template (anwyho/metronome).

   The template repo lists its files in template.json. An app copies them and
   records what it copied in template.lock.json: the template commit and a
   sha256 per file. The check then fails when a copy drifts. An app that must
   differ lists the file under "deviations" with a reason, so every
   difference is written down and reviewed.

     node tools/template.ts check            in an app: copies match the lock
                                             in the template: template.json is valid
     node tools/template.ts sync <dir>       copy the template at <dir> into this
                                             app, and rewrite the lock
     node tools/template.ts status           list each file as same, drifted,
                                             missing or deviation */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

export interface Manifest {
  /** Files an app copies verbatim, at the same path. */
  readonly files: readonly string[];
}

export interface Lock {
  readonly source: string;
  readonly commit: string;
  /** Template content hash per file, at `commit`. */
  readonly files: Readonly<Record<string, string>>;
  /** File -> why this app differs. A reviewed, written-down exception. */
  readonly deviations: Readonly<Record<string, string>>;
}

export type FileState =
  "same" | "drifted" | "missing" | "deviation" | "stale-deviation";

export interface Finding {
  readonly path: string;
  readonly state: FileState;
  readonly message: string;
}

export const sha256 = (bytes: string | Buffer): string =>
  createHash("sha256").update(bytes).digest("hex");

export function parseManifest(raw: unknown): Manifest {
  const files = (raw as { files?: unknown } | null)?.files;
  if (
    !Array.isArray(files) ||
    files.length === 0 ||
    !files.every((f) => typeof f === "string")
  ) {
    throw new Error('template.json must be { "files": ["path", ...] }.');
  }
  return { files };
}

export function parseLock(raw: unknown): Lock {
  const o = (raw ?? {}) as Record<string, unknown>;
  const record = (k: string) => {
    const v: unknown = o[k] ?? {};
    if (
      typeof v !== "object" ||
      v === null ||
      Array.isArray(v) ||
      !Object.values(v).every((x) => typeof x === "string")
    ) {
      throw new Error(`template.lock.json: "${k}" must map paths to strings.`);
    }
    return v as Record<string, string>;
  };
  if (typeof o.source !== "string" || typeof o.commit !== "string") {
    throw new Error(
      'template.lock.json needs "source" and "commit". Recreate it with: npm run template:sync -- <template dir>.',
    );
  }
  return {
    source: o.source,
    commit: o.commit,
    files: record("files"),
    deviations: record("deviations"),
  };
}

/** Pure: what each locked file looks like, given the app's current hashes
    (null = file missing). */
export function drift(
  lock: Lock,
  local: Readonly<Record<string, string | null>>,
): Finding[] {
  const out: Finding[] = [];
  const short = lock.commit.slice(0, 7);
  for (const [path, want] of Object.entries(lock.files)) {
    const have = local[path] ?? null;
    const reason = lock.deviations[path];
    if (reason !== undefined) {
      if (reason.length < 10) {
        out.push({
          path,
          state: "deviation",
          message: `Deviation for ${path} needs a real reason (10+ characters) in template.lock.json.`,
        });
      } else if (have === want) {
        out.push({
          path,
          state: "stale-deviation",
          message: `${path} matches the template again. Remove its entry from "deviations" in template.lock.json.`,
        });
      } else {
        out.push({ path, state: "deviation", message: "" });
      }
      continue;
    }
    if (have === null) {
      out.push({
        path,
        state: "missing",
        message: `${path} is missing. Restore it from the template (${lock.source}@${short}) with: npm run template:sync -- <template dir>.`,
      });
    } else if (have !== want) {
      out.push({
        path,
        state: "drifted",
        message: `${path} differs from the template (${lock.source}@${short}). Make the change in the template repo and sync it here, or revert the local edit. If this app truly must differ, add "${path}": "<why>" to "deviations" in template.lock.json.`,
      });
    } else {
      out.push({ path, state: "same", message: "" });
    }
  }
  for (const path of Object.keys(lock.deviations)) {
    if (lock.files[path] === undefined) {
      out.push({
        path,
        state: "stale-deviation",
        message: `${path} is listed in "deviations" but is not a template file. Remove the entry.`,
      });
    }
  }
  return out;
}

export const failing = (findings: readonly Finding[]): Finding[] =>
  findings.filter((f) => f.message !== "");

/* ---------- effects ---------- */

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

function hashes(
  paths: readonly string[],
  root = ".",
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const p of paths)
    out[p] = existsSync(join(root, p))
      ? sha256(readFileSync(join(root, p)))
      : null;
  return out;
}

function sync(templateDir: string): void {
  const manifest = parseManifest(readJson(join(templateDir, "template.json")));
  const git = (args: string[]) =>
    execFileSync("git", ["-C", templateDir, ...args], {
      encoding: "utf8",
    }).trim();
  const dirty = git(["status", "--porcelain", "--", ...manifest.files]);
  if (dirty !== "") {
    throw new Error(
      `The template has uncommitted changes to template files. Commit them first, so the lock names a real commit:\n${dirty}`,
    );
  }
  const previous = existsSync("template.lock.json")
    ? parseLock(readJson("template.lock.json"))
    : null;
  const deviations = previous?.deviations ?? {};
  const files: Record<string, string> = {};
  for (const path of manifest.files) {
    files[path] = sha256(readFileSync(join(templateDir, path)));
    if (deviations[path] !== undefined) continue;
    mkdirSync(dirname(path), { recursive: true });
    copyFileSync(join(templateDir, path), path);
  }
  const remote = git(["remote", "get-url", "origin"])
    .replace(/^git@github\.com:|^https:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
  const lock: Lock = {
    source: remote,
    commit: git(["rev-parse", "HEAD"]),
    files,
    deviations,
  };
  writeFileSync("template.lock.json", `${JSON.stringify(lock, null, 2)}\n`);
  process.stdout.write(
    `Synced ${String(manifest.files.length)} files from ${lock.source}@${lock.commit.slice(0, 7)}. Kept ${String(Object.keys(deviations).length)} deviation(s).\n`,
  );
}

if (import.meta.main) {
  const [command, arg] = process.argv.slice(2);
  try {
    if (command === "sync") {
      if (arg === undefined)
        throw new Error(
          "Usage: node tools/template.ts sync <path to the template repo>",
        );
      sync(arg);
      process.exit(0);
    }
    if (command === "check" || command === "status") {
      if (!existsSync("template.lock.json")) {
        /* The template repo itself: its manifest must name real files. */
        const manifest = parseManifest(readJson("template.json"));
        const missing = manifest.files.filter((f) => !existsSync(f));
        for (const f of missing)
          console.error(
            `template.json lists ${f}, which does not exist. Add the file or drop the entry.`,
          );
        process.exit(missing.length > 0 ? 1 : 0);
      }
      const lock = parseLock(readJson("template.lock.json"));
      const findings = drift(lock, hashes(Object.keys(lock.files)));
      if (command === "status") {
        for (const f of findings)
          process.stdout.write(`${f.state.padEnd(16)} ${f.path}\n`);
        process.exit(0);
      }
      const bad = failing(findings);
      for (const f of bad) console.error(`template: ${f.message}`);
      process.exit(bad.length > 0 ? 1 : 0);
    }
    throw new Error(
      `Unknown command "${String(command)}". Use check, status or sync <dir>.`,
    );
  } catch (e) {
    console.error(`template: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
