RS-Eric I: evidence for PR #207 (Motion 15), review round 1.

- Before: `main` at fd1767a, Motion 14.14.0, production build.
- After: branch head 8b298ce, Motion 15.0.2 with `pathSpacing: 1`, production build.
- Unfixed: 8b298ce without `pathSpacing: 1`, built only to show what the setting prevents. Used only in `unfixed/` and in the comparison tables.
- Each build was served by `react-router-serve` with mock services (`NODE_ENV=development`, `MOCKS=true`), one after another on the same port, against a disposable test database with synthetic accounts.
- Browser: Playwright's headless Chromium, software rendering. Desktop: 1440x900 at 1x. Mobile: 390x844 at 3x, touch.
- Themes come from the system setting (`colorScheme` light or dark). The reduced-motion setting is `reducedMotion: reduce`.
- Math.random is seeded the same in every page, so the paths and light rays get the same durations on every side.

Folders:

- `first-paint/`: /login as the server renders it, with JavaScript off, desktop. This is the first frame before hydration.
- `paths/`: /login, desktop, on Playwright's fake clock at 5, 10, 20, 30 and 45 s, with the state of all 72 paths as JSON. `server` and `hydrated-0ms` are the server render and the first read after hydration.
- `unfixed/`: the same samples for the unfixed build.
- `screens/`: login, register, the account step and the organization step, per viewport, theme and motion setting, 4 s after hydration on the real clock.
- `recordings/`: the whole flow per viewport, theme and motion setting: login, a client-side move to register, the account step, submitting it, and the organization step.
- `logs/pixel-comparison.md`: exact pixel differences between the builds, with a noise column from a second capture of the same build.
- `logs/path-state.md`: dash gap, drawn length and offset of every path, per stage.
