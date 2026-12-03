/* Shared setup for the browser suites: one browser, a fresh storage context per
   test so a worker or a cache from one scenario cannot answer the next. */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { BrowserContextOptions, Page } from "@playwright/test";
import { launch } from "./browser.js";
import { startServer } from "../../tools/serve.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SW = readFileSync(join(ROOT, "sw.js"), "utf8");

export const VERSION = SW.match(/const VERSION = "([^"]+)"/)![1];
export const BUILD = SW.match(/const BUILD = "([^"]+)"/)![1];
export const PRECACHE = [...SW.matchAll(/^ {2}"([^"]+)",$/gm)].map(
  (m) => m[1]!,
);
export const INDEX = readFileSync(join(ROOT, "index.html"), "utf8");

type TestPage = Page & { errors: string[] };

export async function harness(options: Parameters<typeof startServer>[0] = {}) {
  const server = await startServer(options);
  const browser = await launch();
  return {
    server,
    browser,
    /* A fresh context per page, so a worker or a cache from one scenario
       cannot answer the next. Playwright fixes the viewport and pixel ratio
       per context, so a test that needs a device passes them here. */
    async page(options: BrowserContextOptions = {}): Promise<TestPage> {
      const context = await browser.newContext({
        /* Pinned so 'system' resolves the same way whatever the host machine's
           appearance is set to; otherwise the theme tests only pass in Light. */
        colorScheme: "light",
        ...options,
      });
      /* The `errors` array below is not part of Playwright's Page; naming it
         here is what lets a .ts spec read it. */
      const page = (await context.newPage()) as TestPage;
      /* Pinned to a silent sink for the same reason: a Chrome with no reachable
         audio device stalls the context clock after one render quantum, and the
         transport reports nothing but that clock, so every timing assertion
         would read zero on such a machine and pass. */
      await page.addInitScript(() => {
        const Base = window.AudioContext;
        type SilentSink = { setSinkId?(sink: { type: "none" }): Promise<void> };
        window.AudioContext = class extends Base {
          constructor(options?: AudioContextOptions) {
            super(options);
            void (this as AudioContext & SilentSink)
              .setSinkId?.({ type: "none" })
              .catch(() => {});
          }
        };
      });
      page.errors = [];
      page.on("pageerror", (e) => page.errors.push(e.message));
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/* Resolves false rather than hanging when the install is meant to fail. */
export async function workerActive(page: Page, timeout = 10000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const active = await page.evaluate(() =>
      navigator.serviceWorker
        .getRegistrations()
        .then((rs) => rs.some((r) => !!r.active)),
    );
    if (active) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

export const settle = (page: Page, frames = 3) =>
  page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        const step = () => (n-- > 0 ? requestAnimationFrame(step) : done());
        step();
      }),
    frames,
  );

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  bottom: number;
}

/* The app carries no test hooks; its controls are found the way a reader finds
   them — by the words on them, or by the label a screen reader would read. */
export const rectOfText = (page: Page, text: string): Promise<Rect | null> =>
  page.evaluate((t): Rect | null => {
    const el = [...document.querySelectorAll("button")].find(
      (b) => b.textContent!.trim() === t,
    );
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
    };
  }, text);

export const rectOf = (page: Page, selector: string): Promise<Rect | null> =>
  page.evaluate((s): Rect | null => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
    };
  }, selector);
