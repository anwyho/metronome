/* Template file (see TEMPLATE.md). The device matrix. Every Playwright
   project is generated from this list (playwright.config.ts), so every e2e
   spec runs on every profile and mode. tests/template/device-matrix.test.ts
   pins the required minimum: a profile can be added, never dropped.
   docs/device-test.md is the manual checklist for the same profiles, and the
   same test keeps it in sync.

   Sizes are CSS px (iOS points). "browser" is the visible viewport with the
   browser's toolbars showing. "installed" is the home-screen web app, which
   gets the whole screen and the safe-area insets. No headless browser reports
   insets, so the specs emulate them through --inset-* on :root (the app's
   insets stylesheet, named in app.template.json).

   Every number says where it came from. "estimate" numbers are guesses with a
   reason; check them on the device and promote them to "measured". */

export type Mode = "browser" | "installed";
export type Engine = "webkit" | "chromium";
export type Confidence = "measured" | "derived" | "estimate";

export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly insetTop: number;
  readonly insetBottom: number;
  readonly confidence: Confidence;
  /** Where the numbers came from, or why they are a guess. */
  readonly source: string;
}

export interface DeviceProfile {
  /** Stable id. Used in project names and in docs/device-test.md. */
  readonly id: string;
  readonly name: string;
  readonly engine: Engine;
  readonly scale: number;
  readonly touch: boolean;
  readonly userAgent: string;
  readonly modes: Readonly<Record<Mode, Viewport>>;
}

/* User agents from Playwright's device descriptors (1.65). The app reads only
   the platform tokens, so one iPhone string serves every iPhone. */
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 15_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.4 Mobile/15E148 Safari/604.1";
const MAC_SAFARI_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const METRONOME =
  "Measured on a real device for anwyho/metronome (layout tests @ 2484531).";

export const DEVICES: readonly DeviceProfile[] = [
  {
    id: "macos",
    name: "macOS, Safari",
    engine: "webkit",
    scale: 2,
    touch: false,
    userAgent: MAC_SAFARI_UA,
    modes: {
      browser: {
        width: 1280,
        height: 720,
        insetTop: 0,
        insetBottom: 0,
        confidence: "derived",
        source: "A common laptop window. Desktop windows resize freely.",
      },
      installed: {
        width: 1280,
        height: 800,
        insetTop: 0,
        insetBottom: 0,
        confidence: "estimate",
        source:
          "Safari 'Add to Dock' window: no toolbar, so taller than the tab.",
      },
    },
  },
  {
    id: "iphone-13-mini",
    name: "iPhone 13 mini",
    engine: "webkit",
    scale: 3,
    touch: true,
    userAgent: IPHONE_UA,
    modes: {
      browser: {
        width: 375,
        height: 629,
        insetTop: 0,
        insetBottom: 0,
        confidence: "measured",
        source: METRONOME,
      },
      installed: {
        width: 375,
        height: 812,
        insetTop: 50,
        insetBottom: 34,
        confidence: "measured",
        source: METRONOME,
      },
    },
  },
  {
    id: "iphone-18-pro",
    name: "iPhone 18 Pro",
    engine: "webkit",
    scale: 3,
    touch: true,
    userAgent: IPHONE_UA,
    modes: {
      browser: {
        width: 402,
        height: 696,
        insetTop: 0,
        insetBottom: 0,
        confidence: "derived",
        source:
          "Same panel as the iPhone 17 (metronome's measured 402x696). apple.com/iphone-18-pro/specs: 1206x2622 at 460 ppi = 402x874 @3x.",
      },
      installed: {
        width: 402,
        height: 874,
        insetTop: 62,
        insetBottom: 34,
        confidence: "derived",
        source:
          "apple.com/iphone-18-pro/specs: 1206x2622 @3x. Insets are metronome's measured iPhone 17 values.",
      },
    },
  },
  {
    id: "iphone-duo-outer",
    name: "iPhone Duo, outer screen",
    engine: "webkit",
    scale: 3,
    touch: true,
    userAgent: IPHONE_UA,
    modes: {
      browser: {
        width: 466,
        height: 500,
        insetTop: 0,
        insetBottom: 0,
        confidence: "estimate",
        source:
          "Width from apple.com/iphone-duo/specs (1398x2034) at an assumed @3x. Height = 678 minus the 178px of Safari chrome measured on the iPhone 17.",
      },
      installed: {
        width: 466,
        height: 678,
        insetTop: 62,
        insetBottom: 34,
        confidence: "estimate",
        source:
          "apple.com/iphone-duo/specs: 1398x2034, @3x assumed (Apple does not publish the scale). Insets assumed equal to the iPhone 17 (Dynamic Island).",
      },
    },
  },
  {
    id: "iphone-duo-inner",
    name: "iPhone Duo, inner screen",
    engine: "webkit",
    scale: 3,
    touch: true,
    userAgent: IPHONE_UA,
    modes: {
      browser: {
        width: 626,
        height: 712,
        insetTop: 0,
        insetBottom: 0,
        confidence: "estimate",
        source:
          "Width from apple.com/iphone-duo/specs (1878x2670) at an assumed @3x. Height = 890 minus 178px of Safari chrome.",
      },
      installed: {
        width: 626,
        height: 890,
        insetTop: 62,
        insetBottom: 34,
        confidence: "estimate",
        source:
          "apple.com/iphone-duo/specs: 1878x2670, @3x assumed. Insets assumed equal to the iPhone 17.",
      },
    },
  },
  {
    id: "android",
    name: "Android, Chrome (Pixel 7)",
    engine: "chromium",
    scale: 2.625,
    touch: true,
    userAgent: ANDROID_UA,
    modes: {
      browser: {
        width: 412,
        height: 839,
        insetTop: 0,
        insetBottom: 0,
        confidence: "derived",
        source: "Playwright 'Pixel 7' descriptor.",
      },
      installed: {
        width: 412,
        height: 891,
        insetTop: 0,
        insetBottom: 0,
        confidence: "estimate",
        source:
          "915px screen minus a 24px status bar. Android draws its own bars outside the page unless the app goes edge to edge.",
      },
    },
  },
];

export const MODES: readonly Mode[] = ["browser", "installed"];

/** What a spec reads back from `testInfo.project.metadata`. */
export interface ProfileRun {
  readonly profile: DeviceProfile;
  readonly mode: Mode;
  readonly viewport: Viewport;
}

export const projectName = (profile: DeviceProfile, mode: Mode): string =>
  `${profile.id}:${mode}`;
