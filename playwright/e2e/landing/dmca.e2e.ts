import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "../../fixtures";

const path = "/dmca";

test.describe("DMCA policy page", () => {
  test("given: an anonymous user visiting from the landing page footer, should: navigate to /dmca and display the copyright policy and setup notice", async ({
    page,
  }) => {
    await page.goto("/");

    const dmcaLink = page
      .getByRole("navigation", { name: /legal links/i })
      .getByRole("link", { name: /^dmca$/i });
    await expect(dmcaLink).toHaveAttribute("href", path);
    await dmcaLink.click();

    await expect(page).toHaveURL(path);
    await expect(page).toHaveTitle(/dmca policy/i);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /dmca copyright policy & designated agent/i,
      }),
    ).toBeVisible();
    await expect(
      page.getByText(/dmca designated agent not yet configured/i),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: /submitting a takedown notice/i,
      }),
    ).toBeVisible();
  });

  test("given: an anonymous user, should: lack any automatically detectable accessibility issues", async ({
    page,
  }) => {
    await page.goto(path);

    const accessibilityScanResults = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .analyze();

    expect(accessibilityScanResults.violations).toEqual([]);
  });
});
