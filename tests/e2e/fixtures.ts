/* Template file (see TEMPLATE.md). Shared e2e setup. Specs import `test`,
   `expect` and `Page` from here, never from @playwright/test directly
   (tools/guard.ts enforces it), so every spec gets the device profile it
   runs on, and a page that looks like that device: insets emulated and, in
   installed mode, display-mode: standalone. */

import {
  test as base,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { appConfig } from "../../tools/app-config.ts";
import type { ProfileRun } from "./devices.ts";

export { expect };
export type { Page };

export const APP = appConfig();

/** Every screen the layout specs walk: app.template.json "screens". */
export const SCREENS = APP.screens;

export function runOf(info: TestInfo): ProfileRun {
  const run = info.project.metadata as Partial<ProfileRun>;
  if (
    run.profile === undefined ||
    run.mode === undefined ||
    run.viewport === undefined
  ) {
    throw new Error(
      `Project "${info.project.name}" has no device profile. Projects come from tests/e2e/devices.ts; run through playwright.config.ts.`,
    );
  }
  return run as ProfileRun;
}

async function emulate(page: Page, run: ProfileRun): Promise<void> {
  if (run.mode !== "installed") return;
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string): MediaQueryList => {
      const list = real(query);
      if (query.includes("display-mode: standalone")) {
        Object.defineProperty(list, "matches", { value: true });
      }
      return list;
    };
    Object.defineProperty(navigator, "standalone", { value: true });
  });
}

export async function openScreen(
  page: Page,
  run: ProfileRun,
  path: string,
): Promise<void> {
  await emulate(page, run);
  await page.goto(path);
  await page.evaluate(
    ([top, bottom]) => {
      const root = document.documentElement.style;
      root.setProperty("--inset-top", `${String(top)}px`);
      root.setProperty("--inset-bottom", `${String(bottom)}px`);
    },
    [run.viewport.insetTop, run.viewport.insetBottom] as const,
  );
  await page.locator(APP.ready).first().waitFor();
  /* Let layout settle after the inset change. */
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            done();
          });
        });
      }),
  );
}

export const test = base;
