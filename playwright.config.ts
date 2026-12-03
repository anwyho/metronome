import { createServer } from "node:net";
/* Template file (see TEMPLATE.md). One Playwright project per device profile
   and mode. App specifics (how to serve, where) come from app.template.json. */

import { defineConfig, type Project } from "@playwright/test";
import { appConfig } from "./tools/app-config.ts";
import {
  DEVICES,
  MODES,
  projectName,
  type ProfileRun,
} from "./tests/e2e/devices.ts";

/* One project per device profile and mode, generated from the matrix. A spec
   cannot run on fewer devices than the matrix lists; to skip one it must say
   so in code, where review sees it. */
const projects: Project[] = DEVICES.flatMap((profile) =>
  MODES.map((mode): Project => {
    const viewport = profile.modes[mode];
    const metadata: ProfileRun = { profile, mode, viewport };
    return {
      name: projectName(profile, mode),
      metadata,
      use: {
        browserName: profile.engine,
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: profile.scale,
        hasTouch: profile.touch,
        isMobile: profile.touch,
        userAgent: profile.userAgent,
      },
    };
  }),
);

/* A free port per run. Several agents and worktrees run e2e on one machine at
   once, so a fixed port collides. Workers re-load this file, so the first
   load (the runner) picks the port and passes it down through the env. */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  await new Promise((done) => server.close(done));
  if (address === null || typeof address === "string") {
    throw new Error("Could not find a free port for the e2e server.");
  }
  return address.port;
}
process.env.TEMPLATE_E2E_PORT ??= String(await freePort());
const PORT = Number(process.env.TEMPLATE_E2E_PORT);
const APP = appConfig();
const ORIGIN = `http://127.0.0.1:${String(PORT)}`;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: true,
  fullyParallel: true,
  retries: 0,
  reporter: process.env.CI === undefined ? "list" : "github",
  outputDir: "test-results",
  use: {
    baseURL: `${ORIGIN}${APP.path}`,
    /* Layout specs measure the page, not the worker. A worker suite turns it
       back on for itself. */
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects,
  webServer: {
    /* The built app, the way it ships: CSP, inlined theme boot and all. */
    command: APP.serve.replaceAll("{port}", String(PORT)),
    url: `${ORIGIN}${APP.path}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
