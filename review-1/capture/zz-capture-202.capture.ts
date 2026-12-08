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

const waitForHydration = (page: Page) =>
  page.waitForFunction(() => history.scrollRestoration === "manual", null, {
    polling: 50,
  });

const pauseAnimations = async (page: Page) => {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.pause();
  });
  await page.waitForTimeout(750);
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
        await ssr.page.waitForTimeout(750);
        write(
          `paths/${tag}-server.json`,
          JSON.stringify(await readPaths(ssr.page), null, 1),
        );
        write(
          `first-paint/${tag}-server-render.png`,
          await ssr.page.screenshot(),
        );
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
        await live.page.clock.pauseAt(T0 + 5000);
        let now = 5000;
        for (const at of (process.env.CLOCKS ?? "5000,10000,20000").split(",").map(Number)) {
          if (at > now) await live.page.clock.runFor(at - now);
          now = at;
          await pauseAnimations(live.page);
          write(
            `paths/${tag}-clock-${at}ms.json`,
            JSON.stringify(await readPaths(live.page), null, 1),
          );
          write(`paths/${tag}-clock-${at}ms.png`, await live.page.screenshot());
          await live.page.evaluate(() => {
            for (const animation of document.getAnimations())
              animation.play();
          });
        }
        await live.context.close();
      }
    }
  });

  test("screens", async ({ browser }) => {
    test.skip(!PHASES.includes("screens"));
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
          for (const route of ["/login", "/register"]) {
            await page.goto(route);
            await waitForHydration(page);
            await page.waitForTimeout(4000);
            await pauseAnimations(page);
            write(
              `screens/${tag}-${route.slice(1)}.png`,
              await page.screenshot(),
            );
          }

          const user = await loginAndSaveUserAccountToDatabase({
            page,
            user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
          });
          await page.goto("/onboarding/user-account");
          await waitForHydration(page);
          await page.waitForTimeout(4000);
          await pauseAnimations(page);
          write(`screens/${tag}-account.png`, await page.screenshot());

          await page.evaluate(() => {
            for (const animation of document.getAnimations())
              animation.play();
          });
          await page.getByRole("textbox", { name: /name/i }).fill("Ada Example");
          await page.getByRole("button", { name: /continue/i }).click();
          await page.getByText(/create your organization/i).waitFor();
          await page.waitForTimeout(4000);
          await pauseAnimations(page);
          write(`screens/${tag}-organization.png`, await page.screenshot());

          await deleteUserAccountFromDatabaseById(user.id);
          await context.close();
        }
      }
    }
  });

  test("recordings", async ({ browser }) => {
    test.skip(!PHASES.includes("recordings"));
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
