/* Chromium through Playwright, for the app, layout and service-worker suites.
   Chromium because the worker suite needs a full service-worker
   implementation. The template's e2e specs (tests/e2e) run the same app on
   WebKit too. `npx playwright install chromium webkit` provides both. */

import { chromium, type LaunchOptions } from "@playwright/test";

export function launch(options: LaunchOptions = {}) {
  return chromium.launch({
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
    ...options,
  });
}
