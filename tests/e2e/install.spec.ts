/* The metronome's install help, checked against the UI contract in
   metronome/install.ts on every profile: offered in a browser tab, gone
   once installed, titled for the platform, and the dialog fits the screen. */

import { installGuide } from "../../metronome/install.ts";
import { APP, SCREENS, expect, openScreen, runOf, test } from "./fixtures.ts";

test("offers install steps in a tab and hides them once installed", async ({
  page,
}, info) => {
  const run = runOf(info);
  await openScreen(page, run, SCREENS[0]?.path ?? "./");
  const open = page.getByRole("button", { name: "Install app" });

  if (run.mode === "installed") {
    await expect(
      open,
      `${info.project.name}: offered to install an installed app`,
    ).toHaveCount(0);
    return;
  }

  await expect(
    open,
    `${info.project.name}: no install button in a tab`,
  ).toBeVisible();
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const guide = installGuide(
    {
      userAgent: run.profile.userAgent,
      maxTouchPoints: run.profile.touch ? 5 : 0,
      standalone: false,
    },
    APP.name,
  );
  expect(
    guide,
    `${info.project.name}: installGuide() has no steps for this profile's platform`,
  ).not.toBeNull();
  await expect(dialog.getByRole("heading")).toHaveText(guide?.title ?? "");
  await expect(dialog.getByRole("listitem")).toHaveCount(
    guide?.steps.length ?? 0,
  );

  const box = await dialog.boundingBox();
  expect(box, "the dialog has a box").not.toBeNull();
  if (box !== null) {
    const { width, height } = run.viewport;
    expect(
      box.x,
      `${info.project.name}: dialog off the left edge`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      box.x + box.width,
      `${info.project.name}: dialog off the right edge`,
    ).toBeLessThanOrEqual(width);
    expect(
      box.y,
      `${info.project.name}: dialog off the top`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      box.y + box.height,
      `${info.project.name}: dialog off the bottom`,
    ).toBeLessThanOrEqual(height);
  }

  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
});
