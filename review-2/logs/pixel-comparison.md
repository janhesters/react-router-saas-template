RS-Eric I: pixel differences between the Motion 14.14.0 build (before: main, fd1767a) and the Motion 15.0.2 build (after: 8b298ce), review round 2.

Exact count of differing pixels (ImageMagick `compare -metric AE`, no fuzz). Desktop shots are 1440x900; mobile shots are 1170x2532. "Noise" compares two separate captures of the Motion 15 build, so it shows how much one build varies between runs. "Unfixed" is Motion 15.0.2 without `pathSpacing: 1`, built only for this comparison. Every screenshot here passed the completeness check in [completeness.md](completeness.md).

## First paint (server render, JavaScript off), desktop

| Motion setting | Theme | Before vs after | Noise (after vs after) | Before vs unfixed |
|---|---|---|---|---|
| normal | light | 0 | 0 | 0 |
| normal | dark | 0 | 0 | 0 |
| reduce | light | 0 | 0 | 0 |
| reduce | dark | 0 | 0 | 0 |

## Floating paths on /login at fixed clock times, desktop

| Motion setting | Theme | Clock | Before vs after | Noise (after vs after) | Before vs unfixed |
|---|---|---|---|---|---|
| normal | light | 5 s | 53 | 74 | 53 |
| normal | light | 10 s | 20 | 26 | 155 |
| normal | light | 20 s | 43 | 50 | 69 |
| normal | light | 30 s | 51 | 83 | 58 |
| normal | light | 45 s | 64 | 61 | 417 |
| normal | dark | 5 s | 89 | 77 | 41 |
| normal | dark | 10 s | 36 | 34 | 113 |
| normal | dark | 20 s | 58 | 62 | 49 |
| normal | dark | 30 s | 90 | 88 | 41 |
| normal | dark | 45 s | 64 | 42 | 319 |
| reduce | light | 5 s | 201 | 134 | 72 |
| reduce | light | 10 s | 201 | 134 | 72 |
| reduce | light | 20 s | 201 | 134 | 72 |
| reduce | light | 30 s | 201 | 134 | 72 |
| reduce | light | 45 s | 201 | 134 | 133 |
| reduce | dark | 5 s | 19 | 13 | 12 |
| reduce | dark | 10 s | 37 | 33 | 12 |
| reduce | dark | 20 s | 37 | 33 | 12 |
| reduce | dark | 30 s | 37 | 33 | 12 |
| reduce | dark | 45 s | 37 | 33 | 12 |

## Settled screens

Shot 4 s after hydration, with the page clock and Web Animations then frozen. The paths, light rays and globe start when each page hydrates, so with normal motion two captures of one build differ too.

| Viewport | Theme | Motion setting | Page | Before vs after | Noise (after vs after) |
|---|---|---|---|---|---|
| desktop | light | normal | login | 30 | 70 |
| desktop | light | normal | register | 19 | 50 |
| desktop | light | normal | account | 1789 | 1954 |
| desktop | light | normal | organization | 3199 | 2737 |
| desktop | light | reduce | login | 25 | 0 |
| desktop | light | reduce | register | 13 | 28 |
| desktop | light | reduce | account | 0 | 0 |
| desktop | light | reduce | organization | 0 | 0 |
| desktop | dark | normal | login | 18 | 44 |
| desktop | dark | normal | register | 11 | 22 |
| desktop | dark | normal | account | 1531 | 1799 |
| desktop | dark | normal | organization | 3215 | 2866 |
| desktop | dark | reduce | login | 15 | 27 |
| desktop | dark | reduce | register | 17 | 12 |
| desktop | dark | reduce | account | 0 | 0 |
| desktop | dark | reduce | organization | 0 | 0 |
| mobile | light | normal | login | 0 | 0 |
| mobile | light | normal | register | 0 | 0 |
| mobile | light | normal | account | 0 | 0 |
| mobile | light | normal | organization | 0 | 0 |
| mobile | light | reduce | login | 0 | 0 |
| mobile | light | reduce | register | 0 | 0 |
| mobile | light | reduce | account | 0 | 0 |
| mobile | light | reduce | organization | 0 | 0 |
| mobile | dark | normal | login | 0 | 0 |
| mobile | dark | normal | register | 0 | 0 |
| mobile | dark | normal | account | 0 | 0 |
| mobile | dark | normal | organization | 0 | 0 |
| mobile | dark | reduce | login | 0 | 0 |
| mobile | dark | reduce | register | 0 | 0 |
| mobile | dark | reduce | account | 0 | 0 |
| mobile | dark | reduce | organization | 0 | 0 |
