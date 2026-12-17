import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";
import { loginAndSaveUserAccountToDatabase } from "../utils";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import { deleteUserAccountFromDatabaseById } from "~/features/user-accounts/user-accounts-model.server";

const FONT_DELAY_MS = 1500;

/**
 * 1404 CSS pixels wide is where the login quote took three lines in the
 * fallback font and two in Inter, so a font swap there moved it.
 */
const NEAR_QUOTE_WRAP = { height: 900, width: 1404 };

type WindowWithLayoutShift = Window & { layoutShift: number };

const trackLayoutShift = () => {
  const target = window as unknown as WindowWithLayoutShift;
  target.layoutShift = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & {
      hadRecentInput: boolean;
      value: number;
    })[]) {
      if (!entry.hadRecentInput) target.layoutShift += entry.value;
    }
  }).observe({ buffered: true, type: "layout-shift" });
};

const nextPaint = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

/** The font families Chromium actually used to draw the quote's text. */
const quoteFonts = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  await session.send("DOM.enable");
  await session.send("CSS.enable");
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: "blockquote p",
  });
  const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
    nodeId,
  });
  return fonts.map(({ familyName }) => familyName);
};

const pages = [
  { path: "/login", signIn: false },
  { path: "/register", signIn: false },
  { path: "/onboarding/user-account", signIn: true },
];

/** Signs the visitor in when the page needs it, and returns the cleanup. */
const asVisitor = async (page: Page, signIn: boolean) => {
  if (!signIn) return async () => {};
  const user = await loginAndSaveUserAccountToDatabase({
    page,
    user: createPopulatedUserAccount({ imageUrl: "", name: "" }),
  });
  return () => deleteUserAccountFromDatabaseById(user.id);
};

test.describe("Inter font loading", () => {
  for (const { path, signIn } of pages) {
    test(`given: a new visitor near the quote's wrapping width whose Inter font arrives late, should: keep the quote in place and shift no layout on ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize(NEAR_QUOTE_WRAP);
      const cleanUp = await asVisitor(page, signIn);
      await page.addInitScript(trackLayoutShift);
      await page.route("**/fonts/inter/**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, FONT_DELAY_MS));
        await route.continue();
      });
      let hasFontArrived = false;
      const fontArrived = page
        .waitForResponse((response) =>
          response.url().includes("/fonts/inter/Inter-Regular.woff2"),
        )
        .then(() => {
          hasFontArrived = true;
        });

      await page.goto(path, { waitUntil: "commit" });
      const quote = page.locator("blockquote");
      await expect(quote).toBeVisible();
      // Measure the first frame the visitor sees. Layout read by a script
      // before that can still lack the page's stylesheet.
      await page.evaluate(nextPaint);
      const beforeFont = await quote.boundingBox();
      expect(hasFontArrived).toEqual(false);
      await fontArrived;
      await page.evaluate(nextPaint);
      const afterFont = await quote.boundingBox();

      expect(beforeFont).not.toBeNull();
      expect(await quoteFonts(page)).not.toContain("Inter");
      expect(afterFont).toEqual(beforeFont);
      expect(
        await page.evaluate(
          () => (window as unknown as WindowWithLayoutShift).layoutShift,
        ),
      ).toEqual(0);

      await cleanUp();
    });
  }

  for (const { path, signIn } of pages) {
    test(`given: a new visitor whose Inter font arrives on time, should: draw the page in Inter on ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize(NEAR_QUOTE_WRAP);
      const cleanUp = await asVisitor(page, signIn);

      await page.goto(path);
      await expect(page.locator("blockquote")).toBeVisible();

      expect(await quoteFonts(page)).toEqual(["Inter"]);

      await cleanUp();
    });
  }
});
