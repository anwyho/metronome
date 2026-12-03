# The PWA template

This repo is the template for offline-first PWAs: an iPhone-first web app
that installs to the home screen and launches with no network. The template
is the plumbing every such app needs: the offline shell (`pwa/`), the
guardrail tooling, and the device-matrix test harness. The metronome is the
reference app built on it; its UI and visuals are its own, and other apps may
borrow from them freely (see "Patterns worth copying"). Other apps (for example anwyho/splitsies) copy the
template files listed in [`template.json`](template.json) and prove they
still match with `npm run guard`.

**How the rules work.** The rules are checks, like lints. A check fails with
a message that says what is wrong and how to fix it. Agents and people fix it
and carry on. No check stops to ask a person for anything. The prose below
explains the checks; the checks are what count.

## The checks, and where they run

```
edit ─► PostToolUse ─► git commit ─────────────► git push ──► CI
        format +       pre-commit: format,       pre-push:     the same
        guard on       guard + template drift,   npm run       as verify
        that file      lint, types, fast tests   verify
                       (+ device matrix if UI)
                       commit-msg: trailers
```

| Rule                                                                                 | Checked by                             | When it fails             |
| ------------------------------------------------------------------------------------ | -------------------------------------- | ------------------------- |
| No `eslint-disable`, `@ts-ignore`, coverage-ignore comments                          | `tools/guard.ts`                       | commit                    |
| No `.only`; no skips outside e2e; e2e skips carry a reason                           | `tools/guard.ts`                       | commit                    |
| Exact dependency versions; the required npm scripts exist                            | `tools/guard.ts`                       | commit                    |
| Safe areas only via `var(--inset-*)`, defined on `:root`                             | `tools/guard.ts`                       | commit                    |
| e2e specs never set a viewport; they import `./fixtures.ts`                          | `tools/guard.ts`                       | commit                    |
| `AGENTS.md` links this file                                                          | `tools/guard.ts`                       | commit                    |
| Template files match the template (or list a reasoned deviation)                     | `tools/template.ts check`              | commit                    |
| A change to guardrail files says why (`Guardrail-Change:` trailer)                   | `.githooks/commit-msg`                 | commit                    |
| A new dependency says why and what it costs (`Dependency-Added:`)                    | `.githooks/commit-msg`                 | commit                    |
| Every e2e spec runs on every device profile and mode                                 | `playwright.config.ts`                 | commit (UI changes), push |
| The required devices stay in the matrix; the checklist matches                       | `tests/template/device-matrix.test.ts` | commit                    |
| No content under the notch or home indicator; no sideways scroll; 44px touch targets | `tests/e2e/layout.spec.ts`             | commit (UI changes), push |
| Coverage thresholds                                                                  | the app's `test:fast` script           | commit, push              |
| No `--no-verify`, no force push, no hooks-path change                                | `tools/agent-hook.ts` (Claude Code)    | when the command is typed |

## The device matrix

Every app is tested on **macOS**, **iPhone 13 mini**, **iPhone 18 Pro**,
**iPhone Duo outer screen**, and **iPhone Duo inner screen**, each in a
browser tab and installed. Android (Pixel 7) is in the matrix too. Sizes and
their sources are in [`tests/e2e/devices.ts`](tests/e2e/devices.ts); the
manual checklist for real hardware is
[`docs/device-test.md`](docs/device-test.md). Duo numbers are estimates:
Apple publishes pixels, not the scale factor.

- Walk a new screen by adding it to `screens` in `app.template.json`.
- Never set a viewport in a spec. Add a profile to the matrix instead.
- Apple profiles run on WebKit, Safari's engine.

## Things no check can see

- **Prefer no dependency.** Write the small thing, or use the platform. When
  a package clearly wins, the `Dependency-Added:` trailer records why.
- **A failing check is information.** Fix the code. If the check is wrong
  for a real reason, change the check and say why in the commit.
- **Numbers carry a source.** Device sizes, browser behaviour, platform
  steps: a link, or the word "estimate".
- **Several agents may share a repo.** Work in a git worktree on a branch.
  Never force push.

## Patterns worth copying

These are app features in the metronome, not template files. They are not
synced or checked; copy what fits your app.

- **Install help** (`metronome/install.ts`, `ui/components/InstallHint.tsx`,
  `tests/e2e/install.spec.ts`). iOS has no install prompt a page can trigger,
  so an app that wants installs explains the steps. `installGuide()` is pure:
  user agent in, platform steps out (iOS Share → Add to Home Screen, Android
  Chrome's prompt or menu, macOS Safari Add to Dock). The UI shows an
  **Install app** button only in a browser tab, and the e2e spec checks it on
  every device profile.
- **Short-screen tiers** (`styles/app.css`, "short viewports"). Controls give
  height back in steps as the screen gets shorter, so the content never
  collapses and nothing slides under the fold.

## For an app that uses the template

1. Copy `app.template.json` from this repo and fill it in. It is the one file
   where the app tells the template what is its own: name, insets
   stylesheet, how to build and serve, screens, UI paths.
2. `node <template>/tools/template.ts sync <template>` copies every file in
   `template.json` and writes `template.lock.json`.
3. Add the scripts `tools/guard.ts` asks for (`prepare`, `guard`, `check`,
   `test:fast`, `test:e2e`, `verify`) and run `npm install`.
4. To take a template update: `npm run template:sync -- <template dir>`.
5. To differ on purpose: add `"path": "why"` under `deviations` in
   `template.lock.json`. The check then skips that file, and tells you when
   the deviation is no longer needed.

Change a template file in this repo, never in a copy; the copy fails the
drift check until it is synced.

## app.template.json

| Field               | Meaning                                                      |
| ------------------- | ------------------------------------------------------------ |
| `name`              | The app's name.                                              |
| `insetsCss`         | The stylesheet that defines `--inset-*` on `:root`.          |
| `serve`             | Builds and serves the app; `{port}` is replaced.             |
| `path`              | Path the app is served under, e.g. `/` or `/metronome/`.     |
| `ready`             | Selector present once the app has rendered.                  |
| `screens`           | `[{ name, path }]` the layout specs walk.                    |
| `uiPaths`           | Path prefixes whose change runs the device matrix at commit. |
| `touchTargetExempt` | `{ selector: reason }` for controls allowed under 44px.      |
