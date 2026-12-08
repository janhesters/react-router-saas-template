RS-Eric I: evidence for PR #207 (Motion 15), review round 2. It replaces the stills and tables of review round 1, whose capture let some screenshots through with parts of the page unpainted.

- Before: `main` at fd1767a, Motion 14.14.0, production build.
- After: branch head 8b298ce, Motion 15.0.2 with `pathSpacing: 1`, production build.
- Unfixed: 8b298ce without `pathSpacing: 1`, built only to show what the setting prevents. Used only in `unfixed/` and in the comparison tables.
- Each build was served by `react-router-serve` with mock services (`NODE_ENV=development`, `MOCKS=true`) against a disposable test database with synthetic accounts. Before and after ran on the same port, one after the other.
- Browser: Playwright's headless Chromium, software rendering. Desktop: 1440x900 at 1x. Mobile: 390x844 at 3x, touch.
- Themes come from the system setting (`colorScheme` light or dark). The reduced-motion setting is `reducedMotion: reduce`.
- Math.random is seeded the same in every page, so the paths and light rays get the same durations on every side.

How each screenshot was taken: the page clock and all Web Animations are frozen, then Chromium is asked for a shot until two in a row are byte-identical. Chromium sometimes returned a frame with tiles it hadn't painted yet, such as the email field and button; on a page that kept animating, about one shot in three did. A completeness check then confirms that the headings, fields, buttons, form links, quote, path drawing and globe each show in the image. It ran on the PNG originals; the files here are JPEG copies. See `logs/completeness.md`.

Folders:

- `first-paint/`: /login as the server renders it, with JavaScript off, desktop. This is the first frame before hydration.
- `paths/`: /login, desktop, on Playwright's fake clock at 5, 10, 20, 30 and 45 s, with the state of all 72 paths as JSON. `server` and `hydrated-0ms` are the server render and the first read after hydration.
- `unfixed/`: the same samples for the unfixed build.
- `screens/`: login, register, the account step and the organization step, per viewport, theme and motion setting, 4 s after hydration.
- `logs/pixel-comparison.md`: exact pixel differences between the builds, with a noise column from a second capture of the Motion 15 build.
- `logs/path-state.md`: dash gap, drawn length and offset of every path, per stage.
- `logs/completeness.md`: the completeness check of every screenshot.
- `capture/`: the Playwright capture script, its config and the completeness check.

The recordings didn't change: they are in `review-1/recordings/` on this branch, from the same two builds.
