# Working in this repo

This repo is two things: the PWA template (read [`TEMPLATE.md`](TEMPLATE.md)
first) and the metronome, the reference app built on it.

- Template plumbing: `pwa/` (the offline shell; its rules are in
  [`pwa/AGENTS.md`](pwa/AGENTS.md)), `tools/` guard and hooks, the device
  matrix in `tests/e2e/`. A change here reaches every app that syncs the
  template, so keep it app-agnostic.
- The app: `metronome/` (state, timing, install help), `ui/` (Preact
  components), `styles/`. Its own tests are `tests/*.test.ts` (unit) and
  `tests/browser/` (layout, worker, app behaviour).

## Commands

| Command                | What it does                                             |
| ---------------------- | -------------------------------------------------------- |
| `npm run verify`       | Everything CI runs. The pre-push hook runs it.           |
| `npm run test:fast`    | Build, unit tests, template tests. Runs at every commit. |
| `npm run test:browser` | The app's Chromium suites: worker, layout, behaviour.    |
| `npm run test:e2e`     | Template e2e specs on every device profile and mode.     |
| `npm run check`        | Type-check every TypeScript program.                     |
| `npm run guard`        | Repo rules, and the template manifest.                   |

Record real-device runs in [`docs/device-log.md`](docs/device-log.md).
