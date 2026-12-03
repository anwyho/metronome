/* Template file (see TEMPLATE.md). Layout invariants, on every screen, on every profile in the device matrix.
   Each assertion message names the profile, so a failure says which phone. */

import {
  APP,
  SCREENS,
  expect,
  openScreen,
  runOf,
  test,
  type Page,
} from "./fixtures.ts";

const CONTROLS = "button, a[href], input, select, textarea, [role='button']";
/* Everything a person reads or taps. The safe-area check walks all of it, so
   it never passes vacuously on a screen with no controls. */
const CONTENT = `${CONTROLS}, h1, h2, h3, p, li, label, img, svg`;

/* Apple HIG and WCAG 2.5.5 both use 44 px as the smallest comfortable touch
   target. */
const MIN_TARGET = 44;

interface Box {
  readonly label: string;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

for (const screen of SCREENS) {
  test.describe(`${screen.name} screen`, () => {
    test("never scrolls sideways", async ({ page }, info) => {
      const run = runOf(info);
      await openScreen(page, run, screen.path);
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        inner: window.innerWidth,
      }));
      expect(
        widths.scroll,
        `${info.project.name}: the page is ${String(widths.scroll - widths.inner)}px wider than the screen`,
      ).toBeLessThanOrEqual(widths.inner);
    });

    test("keeps all content on screen and clear of the safe areas", async ({
      page,
    }, info) => {
      const run = runOf(info);
      await openScreen(page, run, screen.path);
      const { width, height, insetTop, insetBottom } = run.viewport;
      const boxes = await visible(page, CONTENT);
      expect(
        boxes.length,
        `${info.project.name}: the screen rendered nothing`,
      ).toBeGreaterThan(0);

      for (const box of boxes) {
        const where = `${info.project.name}: "${box.label}"`;
        expect(
          box.left,
          `${where} runs off the left edge`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          box.right,
          `${where} runs off the right edge`,
        ).toBeLessThanOrEqual(width);
        /* Below the first screen is fine: the page scrolls. Only what shows
           on the first screen must clear the status bar and home indicator. */
        if (box.top < height - insetBottom) {
          expect(
            box.top,
            `${where} sits under the status bar`,
          ).toBeGreaterThanOrEqual(insetTop);
          expect(
            box.bottom,
            `${where} sits on the home indicator`,
          ).toBeLessThanOrEqual(height - insetBottom + 0.5);
        }
      }
    });

    test("gives every control a full-size touch target", async ({
      page,
    }, info) => {
      const run = runOf(info);
      test.skip(
        !run.profile.touch,
        "Pointer devices have no touch-target minimum.",
      );
      await openScreen(page, run, screen.path);
      const exempt = Object.keys(APP.touchTargetExempt);
      for (const box of await visible(page, CONTROLS, exempt)) {
        const where = `${info.project.name}: "${box.label}" is ${String(box.width)}x${String(box.height)}`;
        const fix = `${where}. Make it at least ${String(MIN_TARGET)}x${String(MIN_TARGET)}px, or list its selector in app.template.json "touchTargetExempt" with a reason.`;
        expect(box.width, fix).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(box.height, fix).toBeGreaterThanOrEqual(MIN_TARGET);
      }
    });

    test("records a screenshot for review", async ({ page }, info) => {
      await openScreen(page, runOf(info), screen.path);
      await info.attach(`${screen.name}-${info.project.name}.png`, {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    });
  });
}

async function visible(
  page: Page,
  selector: string,
  exempt: readonly string[] = [],
): Promise<Box[]> {
  return page.evaluate(
    ([selector, exempt]) => {
      const out: Box[] = [];
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        if (exempt.some((s) => el.matches(s))) continue;
        /* Content inside a closed <dialog> is not rendered. */
        if (el.closest("dialog:not([open])") !== null) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const text = (el.getAttribute("aria-label") ?? el.textContent).trim();
        out.push({
          label: text === "" ? el.tagName : text,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        });
      }
      return out;
    },
    [selector, exempt] as const,
  );
}
