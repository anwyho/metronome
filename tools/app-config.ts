/* Template file (see TEMPLATE.md). Reads app.template.json, the one file in
   which an app tells the template what is its own. Parsed once, here, into
   typed values; every other template tool imports `appConfig()`.

     node tools/app-config.ts touches-ui <file>...   exit 0 if any file can
                                                     move a pixel, else 1 */

import { existsSync, readFileSync } from "node:fs";

export interface Screen {
  readonly name: string;
  /** Relative to `path`, e.g. "./" or "./#settings". */
  readonly path: string;
}

export interface AppConfig {
  /** The app's name, as the install steps say it. */
  readonly name: string;
  /** The stylesheet that defines --inset-* on :root, and the only file that
      may read env(safe-area-inset-*). */
  readonly insetsCss: string;
  /** Shell command that builds and serves the app; {port} is replaced. */
  readonly serve: string;
  /** Path the app is served under, with leading and trailing slash. */
  readonly path: string;
  /** Selector present once the app has rendered. */
  readonly ready: string;
  /** Every screen the layout specs walk. */
  readonly screens: readonly Screen[];
  /** Path prefixes whose change runs the device matrix at commit time. */
  readonly uiPaths: readonly string[];
  /** Controls allowed below the 44px touch minimum: selector -> reason. */
  readonly touchTargetExempt: Readonly<Record<string, string>>;
}

const FILE = "app.template.json";

function fail(field: string, want: string): never {
  throw new Error(
    `${FILE}: "${field}" must be ${want}. See TEMPLATE.md, "app.template.json".`,
  );
}

const str = (o: Record<string, unknown>, k: string): string => {
  const v = o[k];
  if (typeof v !== "string" || v === "") fail(k, "a non-empty string");
  return v;
};

const strings = (o: Record<string, unknown>, k: string): string[] => {
  const v = o[k];
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) {
    fail(k, "an array of strings");
  }
  return v as string[];
};

export function parseAppConfig(raw: unknown): AppConfig {
  if (typeof raw !== "object" || raw === null) fail("(root)", "an object");
  const o = raw as Record<string, unknown>;
  const path = str(o, "path");
  if (!path.startsWith("/") || !path.endsWith("/")) {
    fail("path", 'a path that starts and ends with "/"');
  }
  const serve = str(o, "serve");
  if (!serve.includes("{port}")) fail("serve", "a command containing {port}");

  const screensRaw = o.screens;
  if (!Array.isArray(screensRaw) || screensRaw.length === 0) {
    fail("screens", "a non-empty array of { name, path }");
  }
  const screens = screensRaw.map((s: unknown, i): Screen => {
    if (typeof s !== "object" || s === null)
      fail(`screens[${String(i)}]`, "an object");
    const so = s as Record<string, unknown>;
    return { name: str(so, "name"), path: str(so, "path") };
  });

  const exemptRaw = o.touchTargetExempt ?? {};
  if (
    typeof exemptRaw !== "object" ||
    exemptRaw === null ||
    Array.isArray(exemptRaw)
  ) {
    fail("touchTargetExempt", "an object of selector -> reason");
  }
  const touchTargetExempt: Record<string, string> = {};
  for (const [selector, reason] of Object.entries(exemptRaw)) {
    if (typeof reason !== "string" || reason.length < 10) {
      fail(`touchTargetExempt["${selector}"]`, "a reason of 10+ characters");
    }
    touchTargetExempt[selector] = reason;
  }

  return {
    name: str(o, "name"),
    insetsCss: str(o, "insetsCss"),
    serve,
    path,
    ready: str(o, "ready"),
    screens,
    uiPaths: strings(o, "uiPaths"),
    touchTargetExempt,
  };
}

export function appConfig(root = "."): AppConfig {
  const file = `${root}/${FILE}`;
  if (!existsSync(file)) {
    throw new Error(
      `${FILE} is missing. Copy the one in the template repo and fill it in.`,
    );
  }
  return parseAppConfig(JSON.parse(readFileSync(file, "utf8")));
}

export function touchesUi(
  config: AppConfig,
  files: readonly string[],
): boolean {
  return files.some((f) =>
    config.uiPaths.some((p) => f === p || f.startsWith(p)),
  );
}

if (import.meta.main) {
  const [command, ...files] = process.argv.slice(2);
  if (command === "touches-ui")
    process.exit(touchesUi(appConfig(), files) ? 0 : 1);
  process.stderr.write(
    `app-config: unknown command "${String(command)}". Use touches-ui.\n`,
  );
  process.exit(2);
}
