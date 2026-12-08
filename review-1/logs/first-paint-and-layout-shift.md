# Layout shift (CLS) per page

Cumulative layout shift, measured in Chromium with a PerformanceObserver, from the first visit of each page until it settled. "system" = new visitor, theme from the system setting; "saved" = returning visitor with a saved theme cookie.

Builds:
- `before`: main at ac18959.
- `after`: this branch at 1470c4f.
- `throttled-before`: main, fonts and images delayed by 1.5 s each.
- `throttled-after`: an earlier state of this branch with the font preloads only, before the fallback face; fonts and images delayed. Kept to show what the preloads alone do.
- `thr-fonts-fb`: this branch at 1470c4f, fonts delayed only.
- `throttled-final`: this branch at 1470c4f, fonts and images delayed by 1.5 s each.

On desktop, the remaining 0.0218 on the onboarding steps is one shift of the form footer (`div.z-10 mt-auto`) when Inter replaces the fallback. Main shows 0.1204 there.

| build | scenario | login | register | account | organization |
|---|---|---|---|---|---|
| before | desktop-dark-saved | 0 | 0 | 0 | 0 |
| before | desktop-dark-system | 0.0005 | 0.0005 | 0 | 0 |
| before | desktop-light-saved | 0 | 0 | 0 | 0 |
| before | desktop-light-system | 0.0005 | 0.0005 | 0 | 0 |
| before | mobile-dark-saved | 0 | 0 | 0 | 0 |
| before | mobile-dark-system | 0 | 0 | 0 | 0 |
| before | mobile-light-saved | 0 | 0 | 0 | 0 |
| before | mobile-light-system | 0 | 0 | 0 | 0 |
| after | desktop-dark-saved | 0 | 0 | 0 | 0 |
| after | desktop-dark-system | 0 | 0 | 0 | 0 |
| after | desktop-light-saved | 0 | 0 | 0 | 0 |
| after | desktop-light-system | 0 | 0 | 0 | 0 |
| after | mobile-dark-saved | 0 | 0 | 0 | 0 |
| after | mobile-dark-system | 0 | 0 | 0 | 0 |
| after | mobile-light-saved | 0 | 0 | 0 | 0 |
| after | mobile-light-system | 0 | 0 | 0 | 0 |
| throttled-before | desktop-dark-system | 0.0005 | 0.0005 | 0.1204 | 0.1204 |
| throttled-before | desktop-light-system | 0.0005 | 0.0005 | 0.1204 | 0.1204 |
| throttled-before | mobile-dark-system | 0.0006 | 0.0006 | 0.0002 | 0.0002 |
| throttled-before | mobile-light-system | 0.0006 | 0.0006 | 0.0002 | 0.0002 |
| throttled-after | desktop-dark-system | 0.0005 | 0.0005 | 0.1204 | 0.1204 |
| throttled-after | desktop-light-system | 0.0005 | 0.0005 | 0.1204 | 0.1204 |
| throttled-after | mobile-dark-system | 0.0006 | 0.0006 | 0.0002 | 0.0002 |
| throttled-after | mobile-light-system | 0.0006 | 0.0006 | 0.0002 | 0.0002 |
| thr-fonts-fb | desktop-dark-system | 0.0002 | 0.0002 | 0.0218 | 0.0218 |
| thr-fonts-fb | desktop-light-system | 0.0002 | 0.0002 | 0.0218 | 0.0218 |
| thr-fonts-fb | mobile-dark-system | 0.0004 | 0.0004 | 0.0001 | 0.0001 |
| thr-fonts-fb | mobile-light-system | 0.0004 | 0.0004 | 0.0001 | 0.0001 |
| throttled-final | desktop-dark-system | 0.0002 | 0.0002 | 0.0218 | 0.0218 |
| throttled-final | desktop-light-system | 0.0002 | 0.0002 | 0.0218 | 0.0218 |
| throttled-final | mobile-dark-system | 0.0004 | 0.0004 | 0.0001 | 0.0001 |
| throttled-final | mobile-light-system | 0.0003 | 0.0003 | 0.0001 | 0.0001 |
