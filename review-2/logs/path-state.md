RS-Eric I: state of the 72 floating paths on /login, desktop 1440x900, review round 2. Before = Motion 14.14.0 (main, fd1767a). After = Motion 15.0.2 with `pathSpacing: 1` (8b298ce). Unfixed = Motion 15.0.2 without it, built only for comparison.

Read in Chromium with `getComputedStyle` and `getAttribute` on every path, in one capture per build. Math.random is seeded the same on every side, so each path gets the same duration. The page runs on Playwright's fake clock, paused 5 s after it starts and then moved forward. Opacity runs as a Web Animation on the browser's own timeline, which the fake clock doesn't move.

Gap = the second value of the computed `stroke-dasharray`: the space between two drawn segments, as a share of the path. Motion 14 used 1. Without `pathSpacing: 1`, Motion 15 makes it `1 - pathLength`, so a segment wraps around to the start of the path.

| Motion setting | Theme | Stage | Gap before | Gap after | Gap unfixed | Max difference in drawn length, before vs after | Max difference in offset, before vs after |
|---|---|---|---|---|---|---|---|
| normal | light | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| normal | light | just hydrated | 1.0 | 1.0 | 0.699 to 0.7 | 0.0000 | 0.0001 |
| normal | light | clock 5 s | 1.0 | 1.0 | 0.534 to 0.587 | 0.0007 | 0.0019 |
| normal | light | clock 10 s | 1.0 | 1.0 | 0.362 to 0.469 | 0.0007 | 0.0019 |
| normal | light | clock 20 s | 1.0 | 1.0 | 0.019 to 0.235 | 0.0007 | 0.0019 |
| normal | light | clock 30 s | 1.0 | 1.0 | 0.375 to 0.7 | 0.0007 | 0.0019 |
| normal | light | clock 45 s | 1.0 | 1.0 | 0.002 to 0.674 | 0.0007 | 0.0019 |
| normal | dark | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| normal | dark | just hydrated | 1.0 | 1.0 | 0.7 | 0.0002 | 0.0007 |
| normal | dark | clock 5 s | 1.0 | 1.0 | 0.536 to 0.588 | 0.0048 | 0.0137 |
| normal | dark | clock 10 s | 1.0 | 1.0 | 0.364 to 0.47 | 0.0048 | 0.0137 |
| normal | dark | clock 20 s | 1.0 | 1.0 | 0.02 to 0.236 | 0.0048 | 0.0137 |
| normal | dark | clock 30 s | 1.0 | 1.0 | 0.001 to 0.698 | 0.0048 * | 0.0137 |
| normal | dark | clock 45 s | 1.0 | 1.0 | 0.003 to 0.675 | 0.0048 | 0.0137 |
| reduce | light | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| reduce | light | just hydrated | 1.0 | 1.0 | 0.694 to 0.695 | 0.0105 | 0.0005 |
| reduce | light | clock 5 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0005 |
| reduce | light | clock 10 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0005 |
| reduce | light | clock 20 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0005 |
| reduce | light | clock 30 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0005 |
| reduce | light | clock 45 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0005 |
| reduce | dark | server render | 1.0 | 1.0 | 0.7 | 0.0000 | 0.0000 |
| reduce | dark | just hydrated | 1.0 | 1.0 | 0.686 | 0.0045 | 0.0014 |
| reduce | dark | clock 5 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0013 |
| reduce | dark | clock 10 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0013 |
| reduce | dark | clock 20 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0013 |
| reduce | dark | clock 30 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0013 |
| reduce | dark | clock 45 s | 1.0 | 1.0 | 0.2 | 0.0000 | 0.0013 |

\* One path sits at the end of its loop, where the drawn length jumps from about 1 back to 0.3, and the two builds caught it on either side of the jump. It is left out of that cell's maximum:

- normal, dark, clock 30 s: path 30, before 0.3022, after 0.9989

The other length and offset differences come from when each page hydrated, not from Motion: each animation starts at the frame that mounts it.

In reduced motion the paths hold still, but where they stop differs slightly from run to run. The hook that reads the setting starts as false, so each page first starts the normal animation and stops it once the setting applies. Both builds do this.

Server render of one path, as attributes:

- before: `{"stroke-dasharray": "0.3 1", "stroke-dashoffset": "0", "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`
- after: `{"stroke-dasharray": "0.3 1", "stroke-dashoffset": null, "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`
- unfixed: `{"stroke-dasharray": "0.3 0.7", "stroke-dashoffset": null, "pathLength": "1", "opacity": null, "stroke-width": "0.65", "stroke-opacity": "0.25", "style": "opacity:0.6"}`

Motion 15 no longer writes `stroke-dashoffset="0"` when no offset is set. 0 is the browser's default, and the server-rendered screens match to the pixel.
