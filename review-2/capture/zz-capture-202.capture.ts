import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";

import { test } from "./fixtures";
import { loginAndSaveUserAccountToDatabase } from "./utils";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import { deleteUserAccountFromDatabaseById } from "~/features/user-accounts/user-accounts-model.server";

const OUT = process.env.OUT ?? "";
const BUILD = process.env.BUILD ?? "";
const PHASES = (process.env.PHASES ?? "paths,screens,recordings").split(",");
const CLOCKS = (process.env.CLOCKS ?? "5000,10000,20000,30000,45000")
  .split(",")
  .map(Number);
const T0 = new Date("2026-12-08T10:00:00Z").getTime();

const viewports = {
  desktop: { deviceScaleFactor: 1, viewport: { height: 900, width: 1440 } },
  mobile: {
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    viewport: { height: 844, width: 390 },
  },
} satisfies Record<string, BrowserContextOptions>;

const write = (file: string, data: string | Buffer) => {
  const target = path.join(OUT, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, data);
};

function seedRandom() {
  let seed = 202;
  Math.random = () => {
    seed = Math.trunc(seed + 0x6d_2b_79_f5);
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const readPaths = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg[viewBox="0 0 696 316"] path')].map(
      (element) => {
        const style = getComputedStyle(element);
        return {
          attributes: Object.fromEntries(
            [
              "stroke-dasharray",
              "stroke-dashoffset",
              "pathLength",
              "opacity",
              "stroke-width",
              "stroke-opacity",
              "style",
            ].map((name) => [name, element.getAttribute(name)]),
          ),
          computed: {
            opacity: style.opacity,
            strokeDasharray: style.strokeDasharray,
            strokeDashoffset: style.strokeDashoffset,
            strokeOpacity: style.strokeOpacity,
            strokeWidth: style.strokeWidth,
          },
        };
      },
    ),
  );

/** Boxes of the content each screenshot must show, for the completeness check. */
const readContentBoxes = (page: Page) =>
  page.evaluate(() => {
    const selectors = [
      "main h1",
      "main input:not([type=hidden])",
      "main button",
      "main form a",
      "main blockquote",
      'main svg[viewBox="0 0 696 316"]',
      "main canvas",
    ];
    const width = window.innerWidth;
    const height = window.innerHeight;
    return selectors.flatMap((selector) =>
      [...document.querySelectorAll(selector)].flatMap((element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const x = Math.max(0, box.left);
        const y = Math.max(0, box.top);
        const right = Math.min(width, box.right);
        const bottom = Math.min(height, box.bottom);
        const hidden =
          style.visibility === "hidden" ||
          style.display === "none" ||
          !element.checkVisibility({ opacityProperty: true });
        if (hidden || right - x < 4 || bottom - y < 4) return [];
        return [{ height: bottom - y, selector, width: right - x, x, y }];
      }),
    );
  });

const waitForHydration = (page: Page) =>
  page.waitForFunction(() => history.scrollRestoration === "manual", null, {
    polling: 50,
  });

const freeze = async (page: Page) => {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 50);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.pause();
  });
};

const resume = async (page: Page) => {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.play();
  });
  await page.clock.resume();
};

/**
 * Chromium sometimes hands out a frame with tiles it hasn't painted yet. On a
 * frozen page, shoot until two shots in a row are byte-identical, then keep it
 * with the boxes of what it must show.
 */
const shoot = async (page: Page) => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await page.screenshot();
    } catch (error) {
      if (attempt >= 5) throw error;
      await page.waitForTimeout(300);
    }
  }
};

const stableShot = async (page: Page, file: string) => {
  let previous = await shoot(page);
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    await page.waitForTimeout(400);
    const shot = await shoot(page);
    if (shot.equals(previous)) {
      write(file, shot);
      write(
        file.replace(/\.png$/, ".boxes.json"),
        JSON.stringify({ attempts: attempt + 1, boxes: await readContentBoxes(page) }),
      );
      return;
    }
    previous = shot;
  }
  throw new Error(`No stable frame for ${file}`);
};

const newPage = async (
  browser: Browser,
  options: BrowserContextOptions & { motion: "normal" | "reduce" },
) => {
  const { motion, ...rest } = options;
  const context = await browser.newContext({
    ...rest,
    reducedMotion: motion === "reduce" ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  return { context, page };
};

test.describe("motion 15 capture", () => {
  test("paths", async ({ browser }) => {
    test.skip(!PHASES.includes("paths"));
    for (const motion of ["normal", "reduce"] as const) {
      for (const colorScheme of ["light", "dark"] as const) {
        const tag = `${BUILD}-${motion}-${colorScheme}`;

        const ssr = await newPage(browser, {
          ...viewports.desktop,
          colorScheme,
          javaScriptEnabled: false,
          motion,
        });
        await ssr.page.goto("/login");
        await ssr.page.evaluate(() => document.fonts.ready).catch(() => {});
        write(
          `paths/${tag}-server.json`,
          JSON.stringify(await readPaths(ssr.page), null, 1),
        );
        await stableShot(ssr.page, `first-paint/${tag}-server-render.png`);
        await ssr.context.close();

        const live = await newPage(browser, {
          ...viewports.desktop,
          colorScheme,
          motion,
        });
        await live.page.addInitScript(seedRandom);
        await live.page.clock.install({ time: T0 });
        await live.page.goto("/login");
        await waitForHydration(live.page);
        write(
          `paths/${tag}-hydrated-0ms.json`,
          JSON.stringify(await readPaths(live.page), null, 1),
        );
        await live.page.clock.pauseAt(T0 + CLOCKS[0]);
        let now = CLOCKS[0];
        for (const at of CLOCKS) {
          if (at > now) await live.page.clock.runFor(at - now);
          now = at;
          await live.page.evaluate(() => {
            for (const animation of document.getAnimations()) animation.pause();
          });
          write(
            `paths/${tag}-clock-${at}ms.json`,
            JSON.stringify(await readPaths(live.page), null, 1),
          );
          await stableShot(live.page, `paths/${tag}-clock-${at}ms.png`);
          await live.page.evaluate(() => {
            for (const animation of document.getAnimations()) animation.play();
          });
        }
        await live.context.close();
      }
    }
  });

  test("screens", async ({ browser }) => {
    test.skip(!PHASES.includes("screens"));
    test.setTimeout(900_000);
    for (const [viewportName, viewport] of Object.entries(viewports)) {
      for (const colorScheme of ["light", "dark"] as const) {
        for (const motion of ["normal", "reduce"] as const) {
          const tag = `${BUILD}-${viewportName}-${colorScheme}-${motion}`;
          const { context, page } = await newPage(browser, {
            ...viewport,
            colorScheme,
            motion,
          });
          await page.addInitScript(seedRandom);
          await page.clock.install({ time: T0 });

          for (const route of ["/login", "/register"]) {
            await page.goto(route);
            await waitForHydration(page);
            await page.waitForTimeout(4000);
            await freeze(page);
            await stableShot(page, `screens/${tag}-${route.slice(1)}.png`);
            await resume(page);
          }

          const user = await loginAndSaveUserAccountToDatabase({
            page,
            user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
          });
          await page.goto("/onboarding/user-account");
          await waitForHydration(page);
          await page.waitForTimeout(4000);
          await freeze(page);
          await stableShot(page, `screens/${tag}-account.png`);
          await resume(page);

          await page.getByRole("textbox", { name: /name/i }).fill("Ada Example");
          await page.getByRole("button", { name: /continue/i }).click();
          await page.getByText(/create your organization/i).waitFor();
          await page.waitForTimeout(4000);
          await freeze(page);
          await stableShot(page, `screens/${tag}-organization.png`);

          await deleteUserAccountFromDatabaseById(user.id);
          await context.close();
        }
      }
    }
  });

  test("recordings", async ({ browser }) => {
    test.skip(!PHASES.includes("recordings"));
    test.setTimeout(600_000);
    for (const [viewportName, viewport] of Object.entries(viewports)) {
      for (const colorScheme of ["light", "dark"] as const) {
        for (const motion of ["normal", "reduce"] as const) {
          const tag = `${BUILD}-${viewportName}-${colorScheme}-${motion}`;
          const directory = path.join(OUT, "recordings-raw", tag);
          const context = await browser.newContext({
            ...viewport,
            colorScheme,
            recordVideo: { dir: directory, size: viewport.viewport },
            reducedMotion: motion === "reduce" ? "reduce" : "no-preference",
          });
          const page = await context.newPage();
          await page.goto("/login");
          await waitForHydration(page);
          await page.waitForTimeout(4000);
          await page.getByRole("link", { name: /sign up/i }).first().click();
          await page.waitForURL(/\/register/);
          await page.waitForTimeout(3000);
          const user = await loginAndSaveUserAccountToDatabase({
            page,
            user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
          });
          await page.goto("/onboarding/user-account");
          await waitForHydration(page);
          await page.waitForTimeout(3000);
          await page.getByRole("textbox", { name: /name/i }).fill("Ada Example");
          await page.getByRole("button", { name: /continue/i }).click();
          await page.getByText(/create your organization/i).waitFor();
          await page.waitForTimeout(3000);
          await context.close();
          await deleteUserAccountFromDatabaseById(user.id);
        }
      }
    }
  });
});
