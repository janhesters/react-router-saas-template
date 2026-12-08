RS-Eric I: state of the 72 floating paths on /login, desktop 1440x900. Before = Motion 14.14.0 (main, fd1767a). After = Motion 15.0.2 with `pathSpacing: 1` (8b298ce). Unfixed = Motion 15.0.2 without it, built only for comparison.

Read in Chromium with `getComputedStyle` and `getAttribute` on every path. Math.random is seeded the same on every side, so each path gets the same duration. The page runs on Playwright's fake clock, paused 5 s after it starts and then moved forward. Opacity runs as a Web Animation on the browser's own timeline, which the fake clock doesn't move.

Gap = the second value of the computed `stroke-dasharray`: the space between two drawn segments, as a share of the path. Motion 14 used 1. Without `pathSpacing: 1`, Motion 15 makes it `1 - pathLength`, so a segment wraps around to the start of the path.

| Motion setting | Theme | Stage | Gap before | Gap after | Gap unfixed | Max difference in drawn length, before vs after | Max difference in offset, before vs after |
|---|---|---|---|---|---|---|---|
| normal | light | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| normal | light | just hydrated | 1.0 | 1.0 | 0.699 | 0.0003 | 0.0008 |
| normal | light | clock 5 s | 1.0 | 1.0 | 0.534 to 0.587 | 0.0012 | 0.0033 |
| normal | light | clock 10 s | 1.0 | 1.0 | 0.363 to 0.47 | 0.0007 | 0.0021 |
| normal | light | clock 20 s | 1.0 | 1.0 | 0.02 to 0.235 | 0.0007 | 0.0021 |
| normal | light | clock 30 s | 1.0 | 1.0 | 0.374 to 0.7 | 0.6992 | 0.0033 |
| normal | light | clock 45 s | 1.0 | 1.0 | 0.001 to 0.673 | 0.0012 | 0.0033 |
| normal | dark | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| normal | dark | just hydrated | 1.0 | 1.0 | 0.699 to 0.7 | 0.0009 | 0.0026 |
| normal | dark | clock 5 s | 1.0 | 1.0 | 0.538 to 0.589 | 0.0035 | 0.0101 |
| normal | dark | clock 10 s | 1.0 | 1.0 | 0.367 to 0.472 | 0.0026 | 0.0076 |
| normal | dark | clock 20 s | 1.0 | 1.0 | 0.023 to 0.238 | 0.0026 | 0.0076 |
| normal | dark | clock 30 s | 1.0 | 1.0 | 0.0 to 0.697 | 0.6976 | 0.0101 |
| normal | dark | clock 45 s | 1.0 | 1.0 | 0.005 to 0.677 | 0.0035 | 0.0101 |
| reduce | light | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| reduce | light | just hydrated | 1.0 | 1.0 | 0.693 to 0.694 | 0.0062 | 0.0008 |
| reduce | light | clock 5 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0006 |
| reduce | light | clock 10 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0017 |
| reduce | light | clock 20 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0017 |
| reduce | light | clock 30 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0006 |
| reduce | light | clock 45 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0006 |
| reduce | dark | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| reduce | dark | just hydrated | 1.0 | 1.0 | 0.699 to 0.7 | 0.0059 | 0.0003 |
| reduce | dark | clock 5 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0016 |
| reduce | dark | clock 10 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0009 |
| reduce | dark | clock 20 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0009 |
| reduce | dark | clock 30 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0016 |
| reduce | dark | clock 45 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0016 |

At normal motion, light theme, 30 s, one path (number 53) sits at the end of its loop: before shows a drawn length of 0.9998 just before it restarts, after shows 0.3006 just after. Every other difference is small.

The small length and offset differences come from when each page hydrated, not from Motion: each animation starts at the frame that mounts it. The 5 s, 30 s and 45 s samples and the server and hydration rows come from a second capture of before and after; the 10 s and 20 s samples come from the first.

In reduced motion the paths hold still, but where they stop differs run to run by up to 0.003 of the path. The hook that reads the setting starts as false, so each page first starts the normal animation and stops it once the setting applies. Both builds do this.

Server render of one path, as attributes:

- before: `{"stroke-dasharray": "0.3 1", "stroke-dashoffset": "0", "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`
- after: `{"stroke-dasharray": "0.3 1", "stroke-dashoffset": null, "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`
- unfixed: `{"stroke-dasharray": "0.3 0.7", "stroke-dashoffset": null, "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`

Motion 15 no longer writes `stroke-dashoffset="0"` when no offset is set. 0 is the browser's default, and the server-rendered screens match to the pixel.
