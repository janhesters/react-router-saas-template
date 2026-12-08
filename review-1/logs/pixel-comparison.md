RS-Eric I: pixel differences between the Motion 14.14.0 build (before: main, fd1767a) and the Motion 15.0.2 build (after: 8b298ce).

Exact count of differing pixels (ImageMagick `compare -metric AE`, no fuzz) in a 1440x900 or 1170x2532 screenshot. "Noise" compares two captures of the Motion 15 build with each other, so it shows how much one build varies between runs. "Unfixed" is Motion 15.0.2 without `pathSpacing: 1`, built only for this comparison.

## First paint (server render, JavaScript off), desktop

| Motion setting | Theme | Before vs after | Before vs unfixed |
|---|---|---|---|
| normal | light | 0 | 0 |
| normal | dark | 0 | 0 |
| reduce | light | 27 | 27 |
| reduce | dark | 0 | 0 |

## Floating paths on /login at fixed clock times, desktop

| Motion setting | Theme | Clock | Before vs after | Noise (after vs after) | Before vs unfixed |
|---|---|---|---|---|---|
| normal | light | 5 s | 65 | 59 | 57 |
| normal | light | 10 s | 18 | 18 | 157 |
| normal | light | 20 s | 39 | 50 | 60 |
| normal | light | 30 s | 85 | – | 102 |
| normal | light | 45 s | 80 | – | 449 |
| normal | dark | 5 s | 1134 | 45 | 1127 |
| normal | dark | 10 s | 24 | 15 | 103 |
| normal | dark | 20 s | 56 | 42 | 48 |
| normal | dark | 30 s | 91 | – | 49 |
| normal | dark | 45 s | 51 | – | 332 |
| reduce | light | 5 s | 110 | 54 | 1295 |
| reduce | light | 10 s | 81 | 29 | 54 |
| reduce | light | 20 s | 81 | 29 | 54 |
| reduce | light | 30 s | 183 | – | 182 |
| reduce | light | 45 s | 183 | – | 182 |
| reduce | dark | 5 s | 756 | 13 | 754 |
| reduce | dark | 10 s | 20 | 13 | 33 |
| reduce | dark | 20 s | 20 | 13 | 33 |
| reduce | dark | 30 s | 21 | – | 19 |
| reduce | dark | 45 s | 21 | – | 19 |

## Settled screens

Taken 4 s after hydration on the real clock, with Web Animations paused for the shot. Floating paths and the globe animate on their own clock, so with normal motion the same build differs between runs too.

| Viewport | Theme | Motion setting | Page | Before vs after | Noise (after vs after) |
|---|---|---|---|---|---|
| desktop | light | normal | login | 10 | 8914 |
| desktop | light | normal | register | 0 | 10158 |
| desktop | light | normal | account | 1920 | 1562 |
| desktop | light | normal | organization | 2791 | 3134 |
| desktop | light | reduce | login | 35 | 27 |
| desktop | light | reduce | register | 22 | 35 |
| desktop | light | reduce | account | 0 | 0 |
| desktop | light | reduce | organization | 0 | 0 |
| desktop | dark | normal | login | 11097 | 88 |
| desktop | dark | normal | register | 10235 | 10227 |
| desktop | dark | normal | account | 1931 | 1935 |
| desktop | dark | normal | organization | 2354 | 2414 |
| desktop | dark | reduce | login | 33 | 33 |
| desktop | dark | reduce | register | 29 | 28 |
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
