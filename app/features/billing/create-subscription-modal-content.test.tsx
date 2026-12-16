import { faker } from "@faker-js/faker";
import { href } from "react-router";
import { describe, expect, test } from "vitest";

import { priceLookupKeysByTierAndInterval } from "./billing-constants";
import type { CreateSubscriptionModalContentProps } from "./create-subscription-modal-content";
import { CreateSubscriptionModalContent } from "./create-subscription-modal-content";
import { TEST_PLAN_PRICES } from "~/test/billing-test-prices";
import {
  createRoutesStub,
  render,
  screen,
  userEvent,
  within,
} from "~/test/react-test-utils";
import type { Factory } from "~/utils/types";

const createProps: Factory<CreateSubscriptionModalContentProps> = ({
  currentSeats = faker.number.int({ max: 5, min: 1 }),
  planLimits = { high: 25, low: 1, mid: 10 },
  planPrices = TEST_PLAN_PRICES,
  termsUrl = "https://example.com/terms",
} = {}) => ({
  currentSeats,
  planLimits,
  planPrices,
  termsUrl,
});

describe("CreateSubscriptionModalContent component", () => {
  test("given: terms are unavailable, should: disable all checkout buttons and show no terms link", () => {
    const props = createProps({ termsUrl: null });
    const RouterStub = createRoutesStub([
      {
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);

    expect(
      screen.getByText("Paid checkout is currently unavailable."),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: /terms of service/i }),
    ).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", {
      name: "Subscribe Now",
    })) {
      expect(button).toBeDisabled();
    }
  });

  test("given: the configured annual and monthly Stripe prices differ from the template example, should: disclose the selected recurring amounts", async () => {
    const user = userEvent.setup();
    const props = createProps({
      planPrices: {
        ...TEST_PLAN_PRICES,
        [priceLookupKeysByTierAndInterval.mid.annual]: {
          currency: "usd",
          unitAmount: 48_000,
        },
        [priceLookupKeysByTierAndInterval.mid.monthly]: {
          currency: "usd",
          unitAmount: 4200,
        },
      },
    });
    const RouterStub = createRoutesStub([
      {
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);
    expect(
      screen.getByText(/billed annually \(\$480\/user\/year\)/i),
    ).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Monthly" }));
    expect(
      screen.getByText(/billed monthly \(\$42\/user\/month\)/i),
    ).toBeVisible();
  });

  test("given: default state, should: render annual plans then switch to monthly correctly", async () => {
    const user = userEvent.setup();
    const props = createProps();
    const RouterStub = createRoutesStub([
      {
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);

    // should render the two billing period tabs
    const annualTab = screen.getByRole("tab", { name: "Annual" });
    const monthlyTab = screen.getByRole("tab", { name: "Monthly" });
    expect(annualTab).toHaveAttribute("aria-selected", "true");
    expect(monthlyTab).toHaveAttribute("aria-selected", "false");

    // should render three "Subscribe Now" buttons for annual plans
    const annualButtons = screen.getAllByRole("button", {
      name: "Subscribe Now",
    });
    expect(annualButtons).toHaveLength(3);
    // and each should carry the correct priceId
    expect(annualButtons[0]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.low.annual,
    );
    expect(annualButtons[1]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.mid.annual,
    );
    expect(annualButtons[2]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.high.annual,
    );

    // should render the enterprise "Contact Sales" link
    expect(screen.getByRole("link", { name: "Contact Sales" })).toHaveAttribute(
      "href",
      href("/contact-sales"),
    );

    // when switching to monthly
    await user.click(monthlyTab);

    // should update tab selection
    expect(monthlyTab).toHaveAttribute("aria-selected", "true");
    expect(annualTab).toHaveAttribute("aria-selected", "false");

    // should show the annual savings message
    expect(
      screen.getByText("Save up to 18% on the annual plan."),
    ).toBeInTheDocument();

    // should render three "Subscribe Now" buttons for monthly plans
    const monthlyButtons = screen.getAllByRole("button", {
      name: "Subscribe Now",
    });
    expect(monthlyButtons).toHaveLength(3);
    expect(monthlyButtons[0]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.low.monthly,
    );
    expect(monthlyButtons[1]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.mid.monthly,
    );
    expect(monthlyButtons[2]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.high.monthly,
    );
  });

  test("given: 2 seats in use (low limit = 1), should: disable Hobby and show warning", () => {
    const props = createProps({
      currentSeats: 2,
      planLimits: { high: 25, low: 1, mid: 10 },
    });
    const RouterStub = createRoutesStub([
      {
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);

    // find the three "Subscribe Now" buttons in order: low, mid, high
    const subscribeButtons = screen.getAllByRole("button", {
      name: "Subscribe Now",
    });
    expect(subscribeButtons).toHaveLength(3);

    // Hobby (low) button
    expect(subscribeButtons[0]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.low.annual,
    );
    expect(subscribeButtons[0]).toBeDisabled();

    // Startup (mid) button
    expect(subscribeButtons[1]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.mid.annual,
    );
    expect(subscribeButtons[1]).toBeEnabled();

    // Business (high) button
    expect(subscribeButtons[2]).toHaveAttribute(
      "value",
      priceLookupKeysByTierAndInterval.high.annual,
    );
    expect(subscribeButtons[2]).toBeEnabled();

    // warning alert appears
    const alert = screen.getByRole("alert");
    // title
    expect(
      within(alert).getByText(/why are some plans disabled\?/i),
    ).toBeVisible();
    // description
    expect(
      within(alert).getByText(
        /you currently have 2 users, and the hobby plan only supports 1 user\. please choose a plan that supports at least 2 seats\./i,
      ),
    ).toBeVisible();
  });

  test("given: 12 seats in use (low=1, mid=10), should: disable Hobby & Startup and show combined warning", () => {
    const props = createProps({
      currentSeats: 12,
      planLimits: { high: 25, low: 1, mid: 10 },
    });
    const RouterStub = createRoutesStub([
      {
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);

    // find the three "Subscribe Now" buttons
    const subscribeButtons = screen.getAllByRole("button", {
      name: "Subscribe Now",
    });
    expect(subscribeButtons).toHaveLength(3);

    // Hobby & Startup should be disabled
    expect(subscribeButtons[0]).toBeDisabled();
    expect(subscribeButtons[1]).toBeDisabled();
    // Business remains enabled
    expect(subscribeButtons[2]).toBeEnabled();

    // warning alert mentions both plans
    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByText(/why are some plans disabled\?/i),
    ).toBeVisible();
    expect(
      within(alert).getByText(
        /you currently have 12 users, and the hobby plan only supports 1 user while the startup plan only supports 10 users\. please choose a plan that supports at least 12 seats\./i,
      ),
    ).toBeVisible();
  });

  test("given: a user opens subscription checkout options, should: show auto-renewal terms next to every checkout button and require affirmative consent before submitting", async () => {
    const user = userEvent.setup();
    const submittedFormData: Record<string, FormDataEntryValue>[] = [];
    const props = createProps({ currentSeats: 1 });
    const RouterStub = createRoutesStub([
      {
        action: async ({ request }) => {
          const formData = await request.formData();
          submittedFormData.push(Object.fromEntries(formData.entries()));
          return { ok: true };
        },
        Component: () => <CreateSubscriptionModalContent {...props} />,
        path: "/",
      },
    ]);
    render(<RouterStub initialEntries={["/"]} />);

    // Annual renewal terms appear next to the annual checkout buttons
    expect(
      screen.getByText(
        /billed annually \(\$180\/user\/year\)\. auto-renews yearly until cancelled/i,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /billed annually \(\$300\/user\/year\)\. auto-renews yearly until cancelled/i,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /billed annually \(\$540\/user\/year\)\. auto-renews yearly until cancelled/i,
      ),
    ).toBeVisible();

    // Terms of Service link is visible in the affirmative consent control
    expect(
      screen.getByRole("link", { name: /terms of service/i }),
    ).toHaveAttribute("href", "https://example.com/terms");

    const consentCheckbox = screen.getByRole("checkbox", {
      name: /automatically renews/i,
    });
    expect(consentCheckbox).not.toBeChecked();

    // Attempting to submit without affirmative consent is blocked with an error
    const [hobbyAnnualButton] = screen.getAllByRole("button", {
      name: "Subscribe Now",
    });
    if (!hobbyAnnualButton) {
      throw new Error("Expected Hobby Subscribe Now button");
    }
    await user.click(hobbyAnnualButton);
    expect(
      screen.getByText(
        /please agree to the automatic renewal terms before continuing to checkout/i,
      ),
    ).toBeVisible();
    expect(submittedFormData).toEqual([]);

    // Checking the consent box clears the error and submits autoRenewalConsent=on
    await user.click(consentCheckbox);
    expect(consentCheckbox).toBeChecked();
    expect(
      screen.queryByText(
        /please agree to the automatic renewal terms before continuing to checkout/i,
      ),
    ).not.toBeInTheDocument();

    await user.click(hobbyAnnualButton);
    expect(submittedFormData).toEqual([
      {
        autoRenewalConsent: "on",
        intent: "openCheckoutSession",
        lookupKey: priceLookupKeysByTierAndInterval.low.annual,
      },
    ]);

    // Switching to monthly shows monthly renewal terms next to each button
    await user.click(screen.getByRole("tab", { name: "Monthly" }));
    expect(
      screen.getByText(
        /billed monthly \(\$17\/user\/month\)\. auto-renews monthly until cancelled/i,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /billed monthly \(\$30\/user\/month\)\. auto-renews monthly until cancelled/i,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /billed monthly \(\$55\/user\/month\)\. auto-renews monthly until cancelled/i,
      ),
    ).toBeVisible();
  });
});
