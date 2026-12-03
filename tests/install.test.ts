import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { detectPlatform, installGuide } from "../metronome/install.js";
import { DEVICES } from "./e2e/devices.js";

const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  macFirefox:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectPlatform", () => {
  const cases: [string, string, number, string | null][] = [
    ["iPhone Safari", UA.iphone, 5, "ios"],
    ["iPhone Chrome", UA.iphoneChrome, 5, "ios"],
    ["iPad asking for the desktop site", UA.macSafari, 5, "ios"],
    ["Mac Safari", UA.macSafari, 0, "macos-safari"],
    ["Mac Chrome", UA.macChrome, 0, null],
    ["Mac Firefox", UA.macFirefox, 0, null],
    ["Android Chrome", UA.android, 5, "android"],
    ["Windows Chrome", UA.windows, 0, null],
    ["empty", "", 0, null],
  ];
  for (const [name, ua, touch, want] of cases) {
    it(name, () => {
      assert.equal(detectPlatform(ua, touch), want);
    });
  }
  it("knows the platform of every profile in the device matrix", () => {
    for (const d of DEVICES) {
      assert.notEqual(detectPlatform(d.userAgent, d.touch ? 5 : 0), null, d.id);
    }
  });
});

describe("installGuide", () => {
  const env = (userAgent: string, maxTouchPoints = 5, standalone = false) => ({
    userAgent,
    maxTouchPoints,
    standalone,
  });
  it("offers nothing once installed, or where there is no flow", () => {
    assert.equal(installGuide(env(UA.iphone, 5, true), "App"), null);
    assert.equal(installGuide(env(UA.android, 5, true), "App", true), null);
    assert.equal(installGuide(env(UA.windows, 0), "App"), null);
  });
  it("walks iOS through Share and Add to Home Screen, with no prompt", () => {
    const g = installGuide(env(UA.iphone), "Zed", true);
    assert.equal(g?.platform, "ios");
    assert.equal(g?.promptable, false);
    assert.match(g?.steps.join(" ") ?? "", /Share[\s\S]*Add to Home Screen/);
  });
  it("offers the browser prompt on Android only when one was captured", () => {
    assert.equal(installGuide(env(UA.android), "A", true)?.promptable, true);
    assert.equal(installGuide(env(UA.android), "A")?.promptable, false);
  });
  it("explains Add to Dock on a Mac", () => {
    assert.match(
      installGuide(env(UA.macSafari, 0), "A")?.steps.join(" ") ?? "",
      /Add to Dock/,
    );
  });
  it("names the app in the title and the last step", () => {
    for (const [ua, touch] of [
      [UA.iphone, 5],
      [UA.android, 5],
      [UA.macSafari, 0],
    ] as const) {
      const g = installGuide(env(ua, touch), "Zed");
      assert.match(g?.title ?? "", /Zed/);
      assert.match(g?.steps.at(-1) ?? "", /Zed/);
    }
  });
});
