import { writeFile } from "node:fs/promises";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { loginAndSaveUserAccountToDatabase } from "../../utils";
import type {
  GlobeCanvasReadback,
  GlobeLayout,
  GlobePixelStats,
} from "./onboarding-globe-helpers";
import {
  analyzeGlobePixels,
  countWindowListeners,
  framesUntilPhi,
  installFrameControl,
  isSoftwareRenderer,
  measureGlobeLayout,
  overflowBeyond,
  pngBuffer,
  readWebGlRenderer,
  stepAndReadGlobe,
  stepGlobe,
  toRgbaImage,
} from "./onboarding-globe-helpers";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import { deleteUserAccountFromDatabaseById } from "~/features/user-accounts/user-accounts-model.server";

/**
 * Checks the onboarding globe's WebGL output, lifecycle and layout on a real
 * GPU: a pale sphere with map dots and soft city markers that stay on the
 * sphere, drawn whole inside the onboarding panel. The markers and the outer
 * glow come from the globe's own 2D canvas above cobe's, so the readback
 * composites both.
 *
 * The regular test mode hides the globe, so this suite runs the production
 * build with mocks against the disposable test database. It needs a hardware
 * GPU, so it stays out of `bun run test:e2e`: run `bun run build`, then
 * `bun run test:e2e:webgl`.
 */

const path = "/onboarding/user-account";

const MAP_LOAD_TIMEOUT_MS = 10_000;
const NAVIGATION_TIMEOUT_MS = 15_000;

// Thresholds from this template's build before the overlay (cobe 2.0.1's own
// markers) and after it (cobe 2.1.0 with the overlay's markers), both on an
// AMD GPU, in a 600x600 canvas at five rotations:
// - marker ink outside the sphere: before 443 to 4,926 pixels, after 0;
// - largest marker blob: before 1,991 to 3,709, after 27 to 65;
// - marker ink on the sphere: before 4,589 to 12,210, after 280 to 1,118;
// - map dot pixels: after 2,327 to 6,576; pale sphere share: after 0.955+.
// The limits sit far from both, so other GPUs' anti-aliasing doesn't matter.
const MAX_INK_OUTSIDE_SPHERE = 20;
const MAX_MARKER_BLOB = 300;
const MIN_MARKER_INK = 100;
const MAX_MARKER_INK = 2500;
const MIN_MAP_DOT_PIXELS = 500;
const MIN_PALE_SPHERE_SHARE = 0.85;
const SPHERE_EDGE_TOLERANCE = 3;
const LAYOUT_TOLERANCE = 1;

type Scenario = {
  colorScheme: "dark" | "light";
  deviceScaleFactor: number;
  height: number;
  name: string;
  width: number;
};

const largeDesktop: Scenario = {
  colorScheme: "dark",
  deviceScaleFactor: 2,
  height: 1090,
  name: "desktop-1630x1090-2x-dark",
  width: 1630,
};

const layoutScenarios: Scenario[] = [
  largeDesktop,
  {
    ...largeDesktop,
    colorScheme: "light",
    name: "desktop-1630x1090-2x-light",
  },
  {
    colorScheme: "dark",
    deviceScaleFactor: 1,
    height: 720,
    name: "laptop-1280x720-1x-dark",
    width: 1280,
  },
  {
    colorScheme: "light",
    deviceScaleFactor: 2,
    height: 560,
    name: "short-desktop-1440x560-2x-light",
    width: 1440,
  },
  {
    colorScheme: "dark",
    deviceScaleFactor: 1,
    height: 768,
    name: "lg-1024x768-1x-dark",
    width: 1024,
  },
  {
    colorScheme: "light",
    deviceScaleFactor: 1,
    height: 768,
    name: "below-lg-1023x768-1x-light",
    width: 1023,
  },
  {
    colorScheme: "dark",
    deviceScaleFactor: 3,
    height: 844,
    name: "phone-390x844-3x-dark",
    width: 390,
  },
];

const LG_BREAKPOINT = 1024;

const present = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) {
    throw new Error(`${what} is missing.`);
  }
  return value;
};

const openOnboarding = async ({
  browser,
  reducedMotion = "no-preference",
  scenario,
}: {
  browser: Browser;
  reducedMotion?: "no-preference" | "reduce";
  scenario: Scenario;
}) => {
  const context = await browser.newContext({
    colorScheme: scenario.colorScheme,
    deviceScaleFactor: scenario.deviceScaleFactor,
    reducedMotion,
    viewport: { height: scenario.height, width: scenario.width },
  });
  const page = await context.newPage();
  await page.addInitScript(installFrameControl);
  const user = await loginAndSaveUserAccountToDatabase({
    page,
    user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
  });
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name: /create your account/i }),
  ).toBeVisible();
  return {
    close: async () => {
      await context.close();
      await deleteUserAccountFromDatabaseById(user.id);
    },
    page,
  };
};

const expectHardwareRenderer = async (page: Page, testInfo: TestInfo) => {
  const renderer = await readWebGlRenderer(page);
  testInfo.annotations.push({
    description: `${renderer.vendor} / ${renderer.renderer}`,
    type: "WebGL renderer",
  });
  expect(
    isSoftwareRenderer(renderer.renderer),
    `A hardware WebGL renderer is needed for this proof, but the browser uses "${renderer.renderer}".`,
  ).toBe(false);
};

const readStats = (readback: GlobeCanvasReadback) =>
  analyzeGlobePixels(toRgbaImage(readback));

/** Steps single frames until cobe has uploaded its map texture. */
const waitForMapDots = async (page: Page) => {
  const deadline = Date.now() + MAP_LOAD_TIMEOUT_MS;
  for (;;) {
    const readback = await stepAndReadGlobe(page, 1);
    if (
      readStats(readback).mapDotPixels >= MIN_MAP_DOT_PIXELS ||
      Date.now() > deadline
    ) {
      return readback;
    }
    await page.waitForTimeout(50);
  }
};

/** Steps frames while the page moves on, for redirects that wait for one. */
const stepUntil = async (page: Page, isDone: () => Promise<boolean>) => {
  const deadline = Date.now() + NAVIGATION_TIMEOUT_MS;
  while (!(await isDone())) {
    if (Date.now() > deadline) throw new Error("The page didn't move on.");
    await stepAndReadGlobe(page, 1).catch(() => undefined);
    await page.waitForTimeout(50);
  }
};

const readGlobeAtPhi = async ({ page, phi }: { page: Page; phi: number }) => {
  const { frames } = await stepAndReadGlobe(page, 0);
  return stepAndReadGlobe(page, framesUntilPhi({ currentFrames: frames, phi }));
};

const attachEvidence = async ({
  json,
  name,
  png,
  testInfo,
}: {
  json: unknown;
  name: string;
  png?: Buffer;
  testInfo: TestInfo;
}) => {
  const jsonPath = testInfo.outputPath(`${name}.json`);
  await writeFile(jsonPath, JSON.stringify(json, null, 2));
  await testInfo.attach(`${name}.json`, {
    contentType: "application/json",
    path: jsonPath,
  });
  if (!png) return;
  const pngPath = testInfo.outputPath(`${name}.png`);
  await writeFile(pngPath, png);
  await testInfo.attach(`${name}.png`, {
    contentType: "image/png",
    path: pngPath,
  });
};

/** The sphere is drawn out to its projected edge on every side. */
const sphereShortfall = (stats: GlobePixelStats, image: { size: number }) => {
  const center = image.size / 2;
  const radius = stats.expectedRadius;
  const { bottom, left, right, top } = stats.drawnSphere;
  return {
    bottom: Math.max(0, center + radius - 1 - bottom),
    left: Math.max(0, left - (center - radius)),
    right: Math.max(0, center + radius - 1 - right),
    top: Math.max(0, top - (center - radius)),
  };
};

const expectWholeSphere = (
  stats: GlobePixelStats,
  size: number,
  label: string,
) => {
  const shortfall = sphereShortfall(stats, { size });
  expect
    .soft(
      Math.max(...Object.values(shortfall)),
      `${label}: the drawn sphere stops short of its edge by ${JSON.stringify(shortfall)} canvas pixels`,
    )
    .toBeLessThanOrEqual(SPHERE_EDGE_TOLERANCE);
};

const expectMarkerAppearance = (stats: GlobePixelStats, label: string) => {
  expect
    .soft(stats.paleSphereShare, `${label}: share of pale sphere pixels`)
    .toBeGreaterThanOrEqual(MIN_PALE_SPHERE_SHARE);
  expect
    .soft(stats.mapDotPixels, `${label}: map dot pixels on the sphere`)
    .toBeGreaterThanOrEqual(MIN_MAP_DOT_PIXELS);
  expect
    .soft(stats.markerInkOnSphere, `${label}: marker pixels on the sphere`)
    .toBeGreaterThanOrEqual(MIN_MARKER_INK);
  expect
    .soft(
      stats.markerInkOnSphere,
      `${label}: marker pixels on the sphere, hard discs draw several times more`,
    )
    .toBeLessThanOrEqual(MAX_MARKER_INK);
  expect
    .soft(
      stats.largestMarkerBlob,
      `${label}: pixels of the biggest marker, a hard disc is far bigger than a soft marker`,
    )
    .toBeLessThanOrEqual(MAX_MARKER_BLOB);
  expect
    .soft(
      stats.markerInkOutsideSphere,
      `${label}: marker pixels outside the sphere's edge`,
    )
    .toBeLessThanOrEqual(MAX_INK_OUTSIDE_SPHERE);
};

const countChangedPixels = (
  first: GlobeCanvasReadback,
  second: GlobeCanvasReadback,
) => {
  const a = Buffer.from(first.rgba, "base64");
  const b = Buffer.from(second.rgba, "base64");
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let changed = 0;
  for (let index = 0; index < a.length; index += 4) {
    if (
      a[index] !== b[index] ||
      a[index + 1] !== b[index + 1] ||
      a[index + 2] !== b[index + 2] ||
      a[index + 3] !== b[index + 3]
    ) {
      changed += 1;
    }
  }
  return changed;
};

const drawCallsPerFrame = async (page: Page, frames: number) => {
  const before = await stepAndReadGlobe(page, 0);
  const after = await stepAndReadGlobe(page, frames);
  return (after.drawCalls - before.drawCalls) / frames;
};

const grabGlobe = async (page: Page) => {
  const { height, width, x, y } = present(
    await page.locator("main canvas").first().boundingBox(),
    "the canvas box",
  );
  const center = { x: x + width / 2, y: y + height / 2 };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  return center;
};

test.describe("onboarding globe WebGL rendering", () => {
  test("given: reduced motion on the account screen, should: turn only with a drag and resume from the same angle when the preference changes", async ({
    browser,
  }, testInfo) => {
    const { close, page } = await openOnboarding({
      browser,
      reducedMotion: "reduce",
      scenario: largeDesktop,
    });
    try {
      await expectHardwareRenderer(page, testInfo);
      const atRest = await waitForMapDots(page);
      expectMarkerAppearance(readStats(atRest), "at rest with reduced motion");
      const stillAtRest = await stepAndReadGlobe(page, 60);
      expect(
        countChangedPixels(atRest, stillAtRest),
        "pixels changed by 60 idle frames with reduced motion",
      ).toBe(0);

      const center = await grabGlobe(page);
      await page.mouse.move(center.x + 200, center.y, { steps: 5 });
      const dragged = await stepAndReadGlobe(page, 1);
      expect(
        countChangedPixels(stillAtRest, dragged),
        "pixels changed by a real pointer drag with reduced motion",
      ).toBeGreaterThan(1000);
      await page.mouse.up();
      const released = await stepAndReadGlobe(page, 60);
      expect(countChangedPixels(dragged, released), "idle after release").toBe(
        0,
      );

      const outAndBack = await grabGlobe(page);
      await page.mouse.move(outAndBack.x + 150, outAndBack.y, { steps: 5 });
      const outward = await stepAndReadGlobe(page, 1);
      expect(
        countChangedPixels(released, outward),
        "pixels changed by a drag out with reduced motion",
      ).toBeGreaterThan(1000);
      await page.mouse.move(outAndBack.x, outAndBack.y, { steps: 5 });
      await page.mouse.up();
      const back = await stepAndReadGlobe(page, 1);
      expect(
        countChangedPixels(released, back),
        "pixels changed by a drag out and back to the starting point",
      ).toBe(0);

      await page.emulateMedia({ reducedMotion: "no-preference" });
      const resumed = await stepAndReadGlobe(page, 60);
      expect(
        countChangedPixels(released, resumed),
        "rotation resumes",
      ).toBeGreaterThan(1000);

      const secondGrab = await grabGlobe(page);
      await page.mouse.move(secondGrab.x + 200, secondGrab.y);
      await page.mouse.up();
      for (let frame = 0; frame < 5; frame += 1) {
        await stepGlobe(page, 1);
        await page.waitForTimeout(16);
      }
      const settling = await stepAndReadGlobe(page, 1);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const stopped = await stepAndReadGlobe(page, 1);
      expect(
        countChangedPixels(settling, stopped),
        "the first reduced-motion frame matches the last frame while the drag was settling",
      ).toBe(0);
      const stillStopped = await stepAndReadGlobe(page, 60);
      expect(countChangedPixels(stopped, stillStopped), "stays still").toBe(0);
      expect(
        stillStopped.programsCreated,
        "the same WebGL renderer stays mounted",
      ).toBe(atRest.programsCreated);
    } finally {
      await close();
    }
  });

  test("given: the globe turning through edge and far-side markers, should: draw a pale sphere with map dots and soft markers that stay on the sphere", async ({
    browser,
  }, testInfo) => {
    const { close, page } = await openOnboarding({
      browser,
      scenario: largeDesktop,
    });
    try {
      await expectHardwareRenderer(page, testInfo);
      await waitForMapDots(page);

      for (const phi of [0.5, 1, 2, 3.5, 5]) {
        const readback = await readGlobeAtPhi({ page, phi });
        const stats = readStats(readback);
        await attachEvidence({
          json: stats,
          name: `globe-phi-${phi}`,
          png: pngBuffer(readback),
          testInfo,
        });
        expectMarkerAppearance(stats, `phi ${phi}`);
        expectWholeSphere(stats, readback.canvasBuffer.width, `phi ${phi}`);
      }
    } finally {
      await close();
    }
  });

  test("given: rotation, a drag, a resize, the next step and a re-entry, should: keep one render loop that turns, follows the pointer and redraws the whole sphere", async ({
    browser,
  }, testInfo) => {
    const { close, page } = await openOnboarding({
      browser,
      scenario: largeDesktop,
    });
    try {
      await expectHardwareRenderer(page, testInfo);
      await waitForMapDots(page);

      const drawsPerFrame = await drawCallsPerFrame(page, 10);
      expect(drawsPerFrame, "WebGL draw calls per frame").toBeGreaterThan(0);

      // Rotation: the globe turns on its own.
      const start = await stepAndReadGlobe(page, 0);
      const turned = await stepAndReadGlobe(page, 60);
      expect(
        countChangedPixels(start, turned),
        "pixels changed by 60 frames of rotation",
      ).toBeGreaterThan(1000);

      // Pointer: holding the globe stops the rotation, dragging turns it.
      const center = await grabGlobe(page);
      const held = await stepAndReadGlobe(page, 30);
      const stillHeld = await stepAndReadGlobe(page, 30);
      expect(
        countChangedPixels(held, stillHeld),
        "pixels changed while the pointer holds the globe",
      ).toBe(0);
      await page.mouse.move(center.x + 200, center.y);
      for (let frame = 0; frame < 40; frame += 1) {
        await stepAndReadGlobe(page, 1);
        await page.waitForTimeout(16);
      }
      const dragged = await stepAndReadGlobe(page, 1);
      expect(
        countChangedPixels(stillHeld, dragged),
        "pixels changed by dragging the globe",
      ).toBeGreaterThan(1000);
      await page.mouse.up();
      await page.waitForTimeout(1000);
      const settled = await stepAndReadGlobe(page, 1);
      const released = await stepAndReadGlobe(page, 60);
      expect(
        countChangedPixels(settled, released),
        "pixels changed by 60 frames after the pointer let go",
      ).toBeGreaterThan(1000);

      // Breakpoint: below lg the panel hides, and the globe stops drawing.
      await page.setViewportSize({ height: 800, width: 1000 });
      await page.waitForTimeout(200);
      const hidden = await stepGlobe(page, 2);
      const stillHidden = await stepGlobe(page, 10);
      expect(hidden.layers, "the hidden globe's canvas buffers").toEqual([
        { height: 0, width: 0 },
        { height: 0, width: 0 },
      ]);
      expect(
        stillHidden.drawCalls - hidden.drawCalls,
        "WebGL draw calls in 10 frames while the panel is hidden",
      ).toEqual(0);

      // Resize: back above lg the globe draws again, its drawing buffer
      // follows the canvas, and the sphere stays whole.
      await page.setViewportSize({ height: 800, width: 1180 });
      await page.waitForTimeout(200);
      const resized = await stepAndReadGlobe(page, 2);
      const resizedLayout = await measureGlobeLayout(page);
      const resizedStats = readStats(resized);
      await attachEvidence({
        json: { layout: resizedLayout, stats: resizedStats },
        name: "resized-1180x800",
        png: pngBuffer(resized),
        testInfo,
      });
      expect(resized.canvasBuffer.width).toEqual(
        Math.round(present(resizedLayout.canvas, "the canvas box").width),
      );
      expectMarkerAppearance(resizedStats, "after resizing to 1180x800");
      expectWholeSphere(
        resizedStats,
        resized.canvasBuffer.width,
        "after resizing to 1180x800",
      );
      await page.setViewportSize({
        height: largeDesktop.height,
        width: largeDesktop.width,
      });
      await page.waitForTimeout(200);

      // Next step: the organization step keeps the onboarding layout, so the
      // same renderer keeps drawing with one loop and one size subscription.
      const resizeListeners = await countWindowListeners(page, "resize");
      const { programsCreated, sizeObservers } = await stepAndReadGlobe(
        page,
        0,
      );
      await page
        .getByRole("textbox", { name: /name/i })
        .fill("Taylor Synthetic");
      await page.getByRole("button", { name: /continue/i }).click();
      await stepUntil(page, async () =>
        page.url().endsWith("/onboarding/organization"),
      );
      await waitForMapDots(page);
      expect(await page.locator("main canvas").count()).toEqual(2);
      const nextStep = await stepAndReadGlobe(page, 0);
      expect(
        nextStep.programsCreated,
        "WebGL programs created, showing the globe was not rebuilt",
      ).toEqual(programsCreated);
      expect(nextStep.sizeObservers, "active size observers").toEqual(
        sizeObservers,
      );
      expect(
        await drawCallsPerFrame(page, 10),
        "WebGL draw calls per frame on the next step",
      ).toEqual(drawsPerFrame);
      expect(
        await countWindowListeners(page, "resize"),
        "window resize listeners on the next step",
      ).toEqual(resizeListeners);
      const nextStepReadback = await readGlobeAtPhi({ page, phi: 6 });
      expectMarkerAppearance(readStats(nextStepReadback), "on the next step");

      // Re-entry: leave the onboarding and come back.
      await page.goto("/");
      await page.goBack();
      await expect(page.locator("main canvas")).toHaveCount(2);
      await waitForMapDots(page);
      const reentered = await readGlobeAtPhi({ page, phi: 2 });
      const reenteredStats = readStats(reentered);
      await attachEvidence({
        json: reenteredStats,
        name: "reentered",
        png: pngBuffer(reentered),
        testInfo,
      });
      expectMarkerAppearance(reenteredStats, "after re-entry");
      expect(
        await drawCallsPerFrame(page, 10),
        "WebGL draw calls per frame after re-entry",
      ).toEqual(drawsPerFrame);
      expect(
        reentered.sizeObservers,
        "active size observers after re-entry",
      ).toEqual(sizeObservers);
    } finally {
      await close();
    }
  });

  test("given: a browser without WebGL, should: keep the onboarding form usable and show no part of the globe", async ({
    playwright,
  }) => {
    const browser = await playwright.chromium.launch({
      args: ["--disable-webgl"],
    });
    const context = await browser.newContext({
      colorScheme: "dark",
      reducedMotion: "no-preference",
      viewport: { height: 800, width: 1280 },
    });
    const page = await context.newPage();
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));
    const user = await loginAndSaveUserAccountToDatabase({
      page,
      user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
    });
    try {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: /create your account/i }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.createElement("canvas").getContext("webgl2") ??
            document.createElement("canvas").getContext("webgl"),
        ),
        "a WebGL context in this browser",
      ).toBeNull();
      await page.waitForTimeout(1000);

      const globe = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLCanvasElement>("main canvas")].map(
          (canvas) => {
            const context =
              canvas.width > 0 && canvas.height > 0
                ? canvas.getContext("2d")
                : null;
            const data = context
              ? context.getImageData(0, 0, canvas.width, canvas.height).data
              : [];
            let paintedPixels = 0;
            for (let index = 3; index < data.length; index += 4) {
              if ((data[index] ?? 0) > 0) paintedPixels += 1;
            }
            return {
              opacity: getComputedStyle(canvas).opacity,
              paintedPixels,
            };
          },
        ),
      );
      expect(globe, "the globe's canvases without WebGL").toEqual([
        { opacity: "0", paintedPixels: 0 },
        { opacity: "0", paintedPixels: 0 },
      ]);

      await page
        .getByRole("textbox", { name: /name/i })
        .fill("Taylor Synthetic");
      await expect(page.getByRole("textbox", { name: /name/i })).toHaveValue(
        "Taylor Synthetic",
      );
      expect(pageErrors, "uncaught page errors").toEqual([]);
    } finally {
      await context.close();
      await browser.close();
      await deleteUserAccountFromDatabaseById(user.id);
    }
  });

  for (const scenario of layoutScenarios) {
    test(`given: ${scenario.name}, should: show the whole sphere inside the panel on large screens and hide the panel below lg`, async ({
      browser,
    }, testInfo) => {
      const { close, page } = await openOnboarding({ browser, scenario });
      try {
        await expectHardwareRenderer(page, testInfo);
        const isLarge = scenario.width >= LG_BREAKPOINT;
        const evidence: Record<string, unknown> = { scenario };

        if (!isLarge) {
          const layout = await measureGlobeLayout(page);
          evidence.layout = layout;
          await attachEvidence({
            json: evidence,
            name: scenario.name,
            png: await page.screenshot(),
            testInfo,
          });
          expect(layout.panelVisible).toBe(false);
          expect(layout.form).not.toBeNull();
          const form = present(layout.form, "the form box");
          expect(form.x).toBeGreaterThanOrEqual(0);
          expect(form.x + form.width).toBeLessThanOrEqual(scenario.width);
          await expect(
            page.getByRole("textbox", { name: /name/i }),
          ).toBeVisible();

          const hidden = await stepGlobe(page, 10);
          expect(hidden.layers, "the hidden globe's canvas buffers").toEqual([
            { height: 0, width: 0 },
            { height: 0, width: 0 },
          ]);

          await page.setViewportSize({ height: 800, width: 1280 });
          await expect
            .poll(
              async () => (await stepGlobe(page, 1)).layers[0]?.width,
              "the globe's buffer once the panel shows",
            )
            .toBeGreaterThan(0);
          const shown = await waitForMapDots(page);
          const { layers } = await stepGlobe(page, 1);
          const shownLayout = await measureGlobeLayout(page);
          const shownWidth = Math.round(
            present(shownLayout.canvas, "the canvas box").width,
          );
          expect(layers, "both canvas buffers after widening").toEqual([
            { height: shownWidth, width: shownWidth },
            { height: shownWidth, width: shownWidth },
          ]);
          expectMarkerAppearance(readStats(shown), "after widening");
          return;
        }

        await waitForMapDots(page);
        for (const phi of [2, 5]) {
          const readback = await readGlobeAtPhi({ page, phi });
          const layout: GlobeLayout = await measureGlobeLayout(page);
          const stats = readStats(readback);
          evidence[`phi ${phi}`] = { layout, stats };
          await attachEvidence({
            json: { layout, stats },
            name: `${scenario.name}-phi-${phi}`,
            png: pngBuffer(readback),
            testInfo,
          });

          expect(layout.panelVisible).toBe(true);
          expect(layout.sphere).not.toBeNull();
          expect(layout.clip).not.toBeNull();
          expect(readback.canvasBuffer.width).toEqual(
            Math.round(present(layout.canvas, "the canvas box").width),
          );
          const cut = overflowBeyond({
            inner: present(layout.sphere, "the sphere box"),
            outer: present(layout.clip, "the visible panel area"),
          });
          expect
            .soft(
              Math.max(...Object.values(cut)),
              `phi ${phi}: CSS pixels of the sphere cut off by the panel, ${JSON.stringify(cut)}`,
            )
            .toBeLessThanOrEqual(LAYOUT_TOLERANCE);
          expectWholeSphere(stats, readback.canvasBuffer.width, `phi ${phi}`);
          expectMarkerAppearance(stats, `phi ${phi}`);
          for (const [name, box] of [
            ["quote", layout.quote],
            ["form", layout.form],
          ] as const) {
            expect(box, `${name} box`).not.toBeNull();
            expect
              .soft(
                Math.max(
                  ...Object.values(
                    overflowBeyond({
                      inner: present(box, `the ${name} box`),
                      outer: { ...layout.viewport, x: 0, y: 0 },
                    }),
                  ),
                ),
                `${name} stays inside the viewport`,
              )
              .toBeLessThanOrEqual(LAYOUT_TOLERANCE);
          }
        }
        await page.mouse.move(0, 0);
        await attachEvidence({
          json: evidence,
          name: scenario.name,
          png: await page.screenshot({ animations: "allow" }),
          testInfo,
        });
      } finally {
        await close();
      }
    });
  }
});
