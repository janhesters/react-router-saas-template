import type { BrowserContext, Page } from "@playwright/test";

import { expect, test } from "../../fixtures";
import { loginAndSaveUserAccountToDatabase } from "../../utils";
import { localeCookie } from "~/features/localization/i18next-middleware.server";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import { deleteUserAccountFromDatabaseById } from "~/features/user-accounts/user-accounts-model.server";

type FirstPaint = {
  className: string;
  dir: string;
  heading: string | null;
  lang: string;
};

type Probe = {
  firstPaint: FirstPaint | null;
  mutations: string[];
};

declare global {
  // oxlint-disable-next-line no-var -- Global declarations need `var`.
  var localeProbe: Probe | undefined;
}

/**
 * Records the server-rendered document at DOMContentLoaded, before the client
 * hydrates, and every later change to the html element's `lang`, `dir` and
 * `class` and to the text of the body.
 */
function installFirstPaintProbe() {
  const probe: Probe = { firstPaint: null, mutations: [] };
  globalThis.localeProbe = probe;

  document.addEventListener("DOMContentLoaded", () => {
    const html = document.documentElement;
    probe.firstPaint = {
      className: html.className,
      dir: html.dir,
      heading: document.querySelector("h1")?.textContent ?? null,
      lang: html.lang,
    };

    new MutationObserver((records) => {
      for (const record of records) {
        probe.mutations.push(
          `html ${record.attributeName}: ${record.oldValue} -> ${html.getAttribute(record.attributeName ?? "")}`,
        );
      }
    }).observe(html, {
      attributeFilter: ["class", "dir", "lang"],
      attributeOldValue: true,
    });

    // React's streaming markers are comments and its data arrives in inline
    // scripts. Neither is text the user sees.
    const isVisibleContent = (node: Node) =>
      node.nodeType === Node.TEXT_NODE ||
      (node instanceof Element &&
        !["SCRIPT", "STYLE", "TEMPLATE"].includes(node.nodeName));

    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          if (!isVisibleContent(record.target)) continue;
          probe.mutations.push(
            `text: ${record.oldValue} -> ${record.target.textContent}`,
          );
          continue;
        }
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (!isVisibleContent(node)) continue;
          const text = node.textContent?.trim();
          if (text) probe.mutations.push(`nodes: ${text.slice(0, 80)}`);
        }
      }
    }).observe(document.body, {
      characterData: true,
      characterDataOldValue: true,
      childList: true,
      subtree: true,
    });
  });
}

async function saveLocaleCookie({
  baseURL,
  context,
  locale,
}: {
  baseURL: string;
  context: BrowserContext;
  locale: string;
}) {
  const [nameAndValue = ""] = (await localeCookie.serialize(locale)).split(";");
  const separator = nameAndValue.indexOf("=");
  await context.addCookies([
    {
      name: nameAndValue.slice(0, separator),
      url: baseURL,
      value: nameAndValue.slice(separator + 1),
    },
  ]);
}

const hydrationErrorPattern = /hydrat|did not match|mismatch/i;

/**
 * Opens the page, waits until React hydrated and committed its effects, and
 * returns what the server painted first, what changed afterwards, and the
 * hydration errors the browser logged.
 */
async function visitAndHydrate(page: Page, path: string) {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      hydrationErrorPattern.test(message.text())
    ) {
      hydrationErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    if (hydrationErrorPattern.test(error.message)) {
      hydrationErrors.push(error.message);
    }
  });
  await page.addInitScript(installFirstPaintProbe);

  await page.goto(path);
  await page.waitForFunction(
    () => globalThis.history.scrollRestoration === "manual",
  );
  // Let the effects of the hydration commit, such as a language change, run
  // and paint before reading the probe.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  const probe = await page.evaluate(() => globalThis.localeProbe);

  return { hydrationErrors, probe };
}

const pages = [
  {
    expectedHeadings: { de: "Willkommen zurück", en: "Welcome back" },
    name: "login",
    path: "/login",
  },
  {
    expectedHeadings: { de: "Erstelle ein Konto", en: "Create an account" },
    name: "registration",
    path: "/register",
  },
  {
    expectedHeadings: { de: "Erstelle dein Konto", en: "Create your account" },
    name: "onboarding user account",
    path: "/onboarding/user-account",
    user: () => createPopulatedUserAccount({ imageUrl: "", name: "" }),
  },
  {
    expectedHeadings: {
      de: "Erstelle deine Organisation",
      en: "Create your organization",
    },
    name: "onboarding organization",
    path: "/onboarding/organization",
    user: () => createPopulatedUserAccount(),
  },
] as const;

const scenarios = [
  {
    browserLocale: "de-DE",
    expected: "de",
    name: "a German browser preference",
  },
  {
    browserLocale: "en-US",
    expected: "en",
    name: "an English browser preference",
  },
  {
    browserLocale: "fr-FR",
    expected: "en",
    name: "an unsupported browser language",
  },
  {
    browserLocale: "en-US",
    expected: "de",
    name: "a saved German cookie and an English browser preference",
    savedLocale: "de",
  },
] as const;

for (const scenario of scenarios) {
  test.describe(`localization given: ${scenario.name}`, () => {
    test.use({ locale: scenario.browserLocale });

    for (const target of pages) {
      test(`given: the ${target.name} page, should: paint and hydrate the ${scenario.expected} text without a locale switch`, async ({
        baseURL,
        context,
        page,
      }) => {
        const userAccount =
          "user" in target
            ? await loginAndSaveUserAccountToDatabase({
                page,
                user: target.user(),
              })
            : undefined;
        if ("savedLocale" in scenario) {
          await saveLocaleCookie({
            baseURL: baseURL ?? "http://localhost:3000",
            context,
            locale: scenario.savedLocale,
          });
        }

        const { hydrationErrors, probe } = await visitAndHydrate(
          page,
          target.path,
        );

        const expectedHeading = target.expectedHeadings[scenario.expected];
        expect(probe?.firstPaint).toMatchObject({
          dir: "ltr",
          heading: expectedHeading,
          lang: scenario.expected,
        });
        await expect(page.locator("html")).toHaveAttribute(
          "lang",
          scenario.expected,
        );
        await expect(page.locator("html")).toHaveAttribute(
          "class",
          probe?.firstPaint?.className ?? "",
        );
        await expect(
          page.getByRole("heading", { level: 1, name: expectedHeading }),
        ).toBeVisible();
        expect(probe?.mutations).toEqual([]);
        expect(hydrationErrors).toEqual([]);

        if (userAccount) {
          await deleteUserAccountFromDatabaseById(userAccount.id);
        }
      });
    }
  });
}
