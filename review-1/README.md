RS-Eric I: evidence for PR #201, review round 1.

- Baseline: `main` at ac18959 (cobe 2.0.1), production build.
- Submitted change: branch head 1470c4f (cobe 2.1.0), production build.
- Both served by `react-router-serve` with mocks (`NODE_ENV=development`, because mocks refuse production) against a disposable fixture database, with synthetic accounts.
- Browser: Playwright Chromium, headless, run-owned. WebGL renderer: ANGLE (AMD, AMD Radeon 890M Graphics (radeonsi strix1 ACO), OpenGL ES 3.2), hardware.
- Desktop: 1440x900 at 1x. Mobile: 390x844 at 3x, touch.
- "system" = new visitor, no cookies, theme from the system setting. "saved" = returning visitor with a saved theme cookie.

Folders:
- `screens/`: settled screenshots, `<build>-<viewport>-<theme>-<page>.jpg`.
- `first-paint/`: the first painted frame of `/login` for a new visitor, the next frame, and their difference.
- `recordings/`: the whole flow, login → register → account step → organization step, per theme and viewport.
- `globe/`: WebGL readbacks of the onboarding globe at five angles, and their pixel stats.
- `logs/`: the globe tests on main and on the branch, and the layout-shift tables.
