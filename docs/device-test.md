---
title: Device test checklist
status: living
tags: [testing, pwa, devices]
---

# Device test checklist

> [!info] Template file
> This file comes from the PWA template (anwyho/metronome, see `TEMPLATE.md`). Change it there. Record your own device runs in `docs/device-log.md`, which the app owns.

> [!abstract] What this is
> The automated half of device testing is `npm run test:e2e`. It runs every spec in `tests/e2e/` on every row below, using the sizes in [`tests/e2e/devices.ts`](../tests/e2e/devices.ts). This file is the manual half. Headless WebKit is not Safari on a phone: it has no real safe areas, no home-screen container, no camera, and no airplane mode. Run this checklist on real hardware before each release that changes the UI or the shell.

> [!warning] The matrix is a floor
> `tests/template/device-matrix.test.ts` fails when a required profile is missing, when a profile has no row here, or when an estimate row is not marked as one. Add devices freely. Removing a required one fails that test; change the template if the floor itself should move.

## Matrix

| Run                          | Device            | Mode        | Viewport (CSS px) | Insets top/bottom | Confidence                        |
| ---------------------------- | ----------------- | ----------- | ----------------- | ----------------- | --------------------------------- |
| `macos:browser`              | Mac, Safari       | Tab         | 1280×720          | 0/0               | Derived: a common window size     |
| `macos:installed`            | Mac, Safari       | Add to Dock | 1280×800          | 0/0               | **Estimate.** Measure on device   |
| `iphone-13-mini:browser`     | iPhone 13 mini    | Safari tab  | 375×629           | 0/0               | Measured (metronome)              |
| `iphone-13-mini:installed`   | iPhone 13 mini    | Home Screen | 375×812           | 50/34             | Measured (metronome)              |
| `iphone-18-pro:browser`      | iPhone 18 Pro     | Safari tab  | 402×696           | 0/0               | Derived (Apple specs + iPhone 17) |
| `iphone-18-pro:installed`    | iPhone 18 Pro     | Home Screen | 402×874           | 62/34             | Derived (Apple specs + iPhone 17) |
| `iphone-duo-outer:browser`   | iPhone Duo, outer | Safari tab  | 466×500           | 0/0               | **Estimate.** Measure on device   |
| `iphone-duo-outer:installed` | iPhone Duo, outer | Home Screen | 466×678           | 62/34             | **Estimate.** Measure on device   |
| `iphone-duo-inner:browser`   | iPhone Duo, inner | Safari tab  | 626×712           | 0/0               | **Estimate.** Measure on device   |
| `iphone-duo-inner:installed` | iPhone Duo, inner | Home Screen | 626×890           | 62/34             | **Estimate.** Measure on device   |
| `android:browser`            | Pixel 7, Chrome   | Tab         | 412×839           | 0/0               | Derived (Playwright descriptor)   |
| `android:installed`          | Pixel 7, Chrome   | Installed   | 412×891           | 0/0               | **Estimate.** Measure on device   |

### How to measure a row

Open this snippet in the Safari console (Web Inspector over USB), or paste it into the address bar as a `javascript:` URL:

```js
alert(
  JSON.stringify({
    w: innerWidth,
    h: innerHeight,
    dpr: devicePixelRatio,
    top: getComputedStyle(document.documentElement).getPropertyValue(
      "--inset-top",
    ),
  }),
);
```

`--inset-top` shows the `env()` expression, not its value. For the insets, read the computed `padding-top` of `main` in Web Inspector. Then update `tests/e2e/devices.ts` in the template repo, set `confidence: "measured"`, fix the row above, and sync every app.

## Per-device checks

Run each check on every physical device you have: Mac, 13 mini, 18 Pro, and Duo (both screens, then fold and unfold while the app is open).

### In a browser tab

- [ ] The **Install app** button shows. Its steps match what the device actually shows.
- [ ] Nothing scrolls sideways. Nothing hides under the toolbars.
- [ ] Dark mode (Settings → Display) re-themes without a reload.

### Installed

- [ ] Install by following the app's own **Install app** steps, not from memory.
- [ ] The **Install app** button is gone.
- [ ] Nothing sits under the Dynamic Island, the notch, or the home indicator.
- [ ] Airplane mode, then a cold launch from the Home Screen: the app opens.
- [ ] Rotate (inner Duo screen and Mac window: resize). Layout holds.
- [ ] Duo only: fold and unfold with the app open. Layout reflows to the other screen, with no lost state.

### App-specific checks

Each app lists its own (camera, audio, share sheet, downloads) in `docs/device-log.md`.

## Log

Record each run in `docs/device-log.md`: date, commit, device, runs checked, result.
