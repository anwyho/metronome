/* How to install this web app, per platform. An app feature, not template
   plumbing: TEMPLATE.md lists it under "Patterns worth copying". App-agnostic: the app passes its
   own name in. Two parts:

   - installGuide() is pure. It maps what the page can observe to the steps a
     person should follow, or to null when there is nothing to install.
   - readInstallEnv() reads the browser. It is the only effectful function.

   The UI contract tests/e2e/install.spec.ts checks on every device: a button
   named "Install app" that opens a dialog with the guide's title as its
   heading, the steps as list items, and a "Close" button. Not rendered when
   installGuide() returns null.

   Only iOS needs words: it has no install prompt a page can trigger. Chromium
   browsers on Android fire `beforeinstallprompt`, and the guide says so, so
   the UI can offer a real Install button next to the manual steps. */

export type InstallPlatform = "ios" | "android" | "macos-safari";

export interface InstallEnv {
  readonly userAgent: string;
  readonly maxTouchPoints: number;
  /** display-mode: standalone, or iOS's navigator.standalone. */
  readonly standalone: boolean;
}

export interface InstallGuide {
  readonly platform: InstallPlatform;
  readonly title: string;
  readonly steps: readonly string[];
  /** The browser can show its own install dialog (beforeinstallprompt). */
  readonly promptable: boolean;
}

/** Null when the platform has no install flow worth explaining. */
export function detectPlatform(
  userAgent: string,
  maxTouchPoints: number,
): InstallPlatform | null {
  if (/\b(iPhone|iPad|iPod)\b/.test(userAgent)) return "ios";
  /* iPadOS asks for the desktop site by default and reports a Mac. A Mac has
     no touch screen, so touch points tell them apart. */
  if (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1) return "ios";
  if (/\bAndroid\b/.test(userAgent)) return "android";
  if (
    /\bMacintosh\b/.test(userAgent) &&
    /\bSafari\//.test(userAgent) &&
    !/\b(Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR)\//.test(userAgent)
  ) {
    return "macos-safari";
  }
  return null;
}

export function installGuide(
  env: InstallEnv,
  appName: string,
  promptable = false,
): InstallGuide | null {
  if (env.standalone) return null;
  const platform = detectPlatform(env.userAgent, env.maxTouchPoints);
  switch (platform) {
    case null:
      return null;
    case "ios":
      return {
        platform,
        title: `Install ${appName} on iPhone or iPad`,
        steps: [
          "Open this page in Safari.",
          "Tap the ⋯ button next to the address bar, then tap Share. On older iOS, tap the Share button (a square with an arrow) in the toolbar.",
          "Scroll down and tap Add to Home Screen.",
          "Leave Open as Web App on, then tap Add.",
          `Open ${appName} from your Home Screen. It works offline.`,
        ],
        promptable: false,
      };
    case "android":
      return {
        platform,
        title: `Install ${appName} on Android`,
        steps: [
          "Open this page in Chrome.",
          "Tap the ⋮ menu in the top right corner.",
          "Tap Add to home screen, then Install. Some versions show Install app directly.",
          `Open ${appName} from your home screen. It works offline.`,
        ],
        promptable,
      };
    case "macos-safari":
      return {
        platform,
        title: `Install ${appName} on your Mac`,
        steps: [
          "In Safari's menu bar, choose File, then Add to Dock.",
          "Click Add.",
          `Open ${appName} from the Dock or Launchpad. It works offline.`,
        ],
        promptable: false,
      };
  }
}

/** The one effectful reader. A failing query reads as "not installed". */
export function readInstallEnv(): InstallEnv {
  let standalone = false;
  try {
    standalone = matchMedia("(display-mode: standalone)").matches;
  } catch {
    standalone = false;
  }
  /* iOS before 16.4 does not match display-mode in a home-screen app. */
  const legacy = (navigator as Navigator & { standalone?: boolean }).standalone;
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: standalone || legacy === true,
  };
}

/** Chromium's install prompt event. Not in lib.dom. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
