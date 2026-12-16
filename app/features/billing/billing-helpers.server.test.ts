import Stripe from "stripe";
import { describe, expect, test } from "vitest";

import {
  createOrganizationWithMembershipsAndSubscriptions,
  createPopulatedOrganization,
} from "../organizations/organizations-factories.server";
import { priceLookupKeysByTierAndInterval } from "./billing-constants";
import {
  createPopulatedStripePriceWithProduct,
  createPopulatedStripeSubscriptionItem,
  createPopulatedStripeSubscriptionSchedule,
  createPopulatedStripeSubscriptionScheduleWithPhasesAndPrice,
  createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct,
  createStripeProductWithPrices,
} from "./billing-factories.server";
import type { ProductsForBillingPage } from "./billing-helpers.server";
import {
  extractBaseUrl,
  getCreateSubscriptionModalProps,
  getPlanPrices,
  mapStripeSubscriptionDataToBillingPageProps,
  summarizeStripeEvent,
  toSafeStripeWebhookErrorMessage,
} from "./billing-helpers.server";
import type { BillingPageProps } from "./billing-page";
import { createStripeCustomerDeletedEventFactory } from "./stripe-event-factories.server";
import { createStripeCustomerFactory } from "./stripe-factories.server";
import { StripePriceInterval } from "~/generated/client";

describe.skipIf(!!process.env.CI)(
  "mapStripeSubscriptionDataToBillingPageProps()",
  () => {
    test("given: an active paid monthly plan, should: return correct billing props", () => {
      const now = new Date("2025-06-01T00:00:00.000Z");
      const subscription =
        createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct(
          {
            cancelAtPeriodEnd: false,
            items: [
              {
                price: createPopulatedStripePriceWithProduct({
                  interval: StripePriceInterval.month,
                  lookupKey: priceLookupKeysByTierAndInterval.mid.monthly,
                  product: { maxSeats: 10 },
                  unitAmount: 2000,
                }),
                ...createPopulatedStripeSubscriptionItem({
                  currentPeriodEnd: new Date("2025-06-14T00:00:00.000Z"),
                  currentPeriodStart: new Date("2025-05-15T00:00:00.000Z"),
                }),
              },
            ],
            organizationId: "org-123",
            schedule: {
              phases: [], // No future phases - regular active subscription
            },
            status: "active",
          },
        );
      const organization = createOrganizationWithMembershipsAndSubscriptions({
        memberCount: 4,
        stripeSubscriptions: [subscription],
      });

      const actual = mapStripeSubscriptionDataToBillingPageProps({
        now,
        organization,
      });
      const expected: Omit<BillingPageProps, "createSubscriptionModalProps"> = {
        billingEmail: organization.billingEmail,
        cancelAtPeriodEnd: false,
        cancelOrModifySubscriptionModalProps: {
          canCancelSubscription: true,
          currentTier: "mid",
          currentTierInterval: "monthly",
          termsUrl: "https://example.com/terms",
        },
        currentInterval: "monthly",
        currentMonthlyRatePerUser: 20,
        currentPeriodEnd: new Date("2025-06-14T00:00:00.000Z"),
        currentSeats: 4,
        currentTier: "mid",
        isEnterprisePlan: false,
        isOnFreeTrial: false,
        maxSeats: 10,
        organizationSlug: organization.slug,
        projectedTotal: 80,
        subscriptionStatus: "active",
      };

      expect(actual).toEqual(expected);
    });

    test('given: a subscription cancelled at period end but still ongoing, should: mark status "active"', () => {
      const now = new Date("2025-06-10T00:00:00.000Z");
      const subscription =
        createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct(
          {
            cancelAtPeriodEnd: true,
            items: [
              {
                price: createPopulatedStripePriceWithProduct({
                  interval: StripePriceInterval.month,
                  lookupKey: priceLookupKeysByTierAndInterval.high.monthly,
                  product: { maxSeats: 25 },
                  unitAmount: 5000,
                }),
                ...createPopulatedStripeSubscriptionItem({
                  currentPeriodEnd: new Date("2025-06-30T00:00:00.000Z"),
                  currentPeriodStart: new Date("2025-06-01T00:00:00.000Z"),
                }),
              },
            ],
            organizationId: "org-456",
            schedule: {
              phases: [], // No future phases - subscription will end at period end
            },
            status: "active",
          },
        );
      const organization = createOrganizationWithMembershipsAndSubscriptions({
        memberCount: 8,
        stripeSubscriptions: [subscription],
      });

      const actual = mapStripeSubscriptionDataToBillingPageProps({
        now,
        organization,
      });
      const expected: Omit<BillingPageProps, "createSubscriptionModalProps"> = {
        billingEmail: organization.billingEmail,
        cancelAtPeriodEnd: true,
        cancelOrModifySubscriptionModalProps: {
          canCancelSubscription: false,
          currentTier: "high",
          currentTierInterval: "monthly",
          termsUrl: "https://example.com/terms",
        },
        currentInterval: "monthly",
        currentMonthlyRatePerUser: 50,
        currentPeriodEnd: new Date("2025-06-30T00:00:00.000Z"),
        currentSeats: 8,
        currentTier: "high",
        isEnterprisePlan: false,
        isOnFreeTrial: false,
        maxSeats: 25,
        organizationSlug: organization.slug,
        projectedTotal: 400,
        subscriptionStatus: "active",
      };

      expect(actual).toEqual(expected);
    });

    test('given: a subscription cancelled at period end and it ran out, should: mark status "paused"', () => {
      const now = new Date("2025-06-10T00:00:00.000Z");
      const subscription =
        createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct(
          {
            cancelAtPeriodEnd: true,
            items: [
              {
                price: createPopulatedStripePriceWithProduct({
                  interval: StripePriceInterval.month,
                  lookupKey: priceLookupKeysByTierAndInterval.high.monthly,
                  product: { maxSeats: 25 },
                  unitAmount: 5000,
                }),
                ...createPopulatedStripeSubscriptionItem({
                  currentPeriodEnd: new Date("2025-06-09T00:00:00.000Z"),
                  currentPeriodStart: new Date("2025-06-01T00:00:00.000Z"),
                }),
              },
            ],
            organizationId: "org-456",
            schedule: {
              phases: [], // No future phases - subscription has ended
            },
            status: "active",
          },
        );
      const organization = createOrganizationWithMembershipsAndSubscriptions({
        memberCount: 8,
        stripeSubscriptions: [subscription],
      });

      const actual = mapStripeSubscriptionDataToBillingPageProps({
        now,
        organization,
      });
      const expected: Omit<BillingPageProps, "createSubscriptionModalProps"> = {
        billingEmail: organization.billingEmail,
        cancelAtPeriodEnd: true,
        cancelOrModifySubscriptionModalProps: {
          canCancelSubscription: false,
          currentTier: "high",
          currentTierInterval: "monthly",
          termsUrl: "https://example.com/terms",
        },
        currentInterval: "monthly",
        currentMonthlyRatePerUser: 50,
        currentPeriodEnd: new Date("2025-06-09T00:00:00.000Z"),
        currentSeats: 8,
        currentTier: "high",
        isEnterprisePlan: false,
        isOnFreeTrial: false,
        maxSeats: 25,
        organizationSlug: organization.slug,
        projectedTotal: 400,
        subscriptionStatus: "paused",
      };

      expect(actual).toEqual(expected);
    });

    test("given: a subscription still in free trial, should: flag isOnFreeTrial true", () => {
      const now = new Date("2025-01-10T00:00:00.000Z");
      const organization = createOrganizationWithMembershipsAndSubscriptions({
        memberCount: 2,
        organization: createPopulatedOrganization({
          createdAt: new Date("2024-12-29T00:00:00.000Z"),
        }),
        stripeSubscriptions: [],
      });

      const actual = mapStripeSubscriptionDataToBillingPageProps({
        now,
        organization,
      });

      const expected: Omit<BillingPageProps, "createSubscriptionModalProps"> = {
        billingEmail: organization.billingEmail,
        cancelAtPeriodEnd: false,
        cancelOrModifySubscriptionModalProps: {
          canCancelSubscription: false,
          currentTier: "high",
          currentTierInterval: "monthly",
          termsUrl: "https://example.com/terms",
        },
        currentInterval: "monthly",
        currentMonthlyRatePerUser: 85,
        currentPeriodEnd: organization.trialEnd,
        currentSeats: 2,
        currentTier: "high",
        isEnterprisePlan: false,
        isOnFreeTrial: true,
        maxSeats: 25,
        organizationSlug: organization.slug,
        projectedTotal: 170,
        subscriptionStatus: "active",
      };

      expect(actual).toEqual(expected);
    });

    test("given: a subscription with a pending downgrade, should: return correct billing props", () => {
      const now = new Date("2025-06-15T00:00:00.000Z");
      const subscriptionId =
        createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct()
          .stripeId;
      const subscriptionScheduleId =
        createPopulatedStripeSubscriptionSchedule().stripeId;

      // 1) Start with a live, high-tier subscription
      const subscription = {
        ...createPopulatedStripeSubscriptionWithScheduleAndItemsWithPriceAndProduct(
          {
            cancelAtPeriodEnd: false,
            items: [
              {
                price: createPopulatedStripePriceWithProduct({
                  interval: StripePriceInterval.month,
                  lookupKey: priceLookupKeysByTierAndInterval.high.monthly,
                  product: { maxSeats: 25 },
                  unitAmount: 6000,
                }),
                ...createPopulatedStripeSubscriptionItem({
                  currentPeriodEnd: new Date("2025-06-30T00:00:00.000Z"),
                  currentPeriodStart: new Date("2025-05-01T00:00:00.000Z"),
                }),
              },
            ],
            organizationId: "org-789",
            status: "active",
            stripeId: subscriptionId,
          },
        ),
        schedule: createPopulatedStripeSubscriptionScheduleWithPhasesAndPrice({
          // deep‐override exactly the two phases you care about
          phases: [
            {
              endDate: new Date("2025-06-30T00:00:00.000Z"),
              price: {
                lookupKey: priceLookupKeysByTierAndInterval.high.monthly,
                unitAmount: 6000,
              },
              quantity: 5,
              scheduleId: subscriptionScheduleId,
              startDate: new Date("2025-05-01T00:00:00.000Z"),
            },
            {
              endDate: new Date("2025-07-30T00:00:00.000Z"),
              price: {
                lookupKey: priceLookupKeysByTierAndInterval.low.monthly,
                unitAmount: 2000,
              },
              quantity: 2,
              scheduleId: subscriptionScheduleId,
              startDate: new Date("2025-06-30T00:00:00.000Z"),
            },
          ],
          // force the same IDs you generated above
          stripeId: subscriptionScheduleId,
          subscriptionId,
        }),
      };

      const organization = createOrganizationWithMembershipsAndSubscriptions({
        memberCount: 5,
        stripeSubscriptions: [subscription],
      });

      const actual = mapStripeSubscriptionDataToBillingPageProps({
        now,
        organization,
      });
      const expected: Omit<BillingPageProps, "createSubscriptionModalProps"> = {
        billingEmail: organization.billingEmail,
        cancelAtPeriodEnd: false,
        cancelOrModifySubscriptionModalProps: {
          canCancelSubscription: true,
          currentTier: "high",
          currentTierInterval: "monthly",
          termsUrl: "https://example.com/terms",
        },
        currentInterval: "monthly",
        currentMonthlyRatePerUser: 60,
        currentPeriodEnd: new Date("2025-06-30T00:00:00.000Z"),
        currentSeats: 5,
        currentTier: "high",
        isEnterprisePlan: false,
        isOnFreeTrial: false,
        maxSeats: 25,
        organizationSlug: organization.slug,
        pendingChange: {
          pendingChangeDate: new Date("2025-06-30T00:00:00.000Z"),
          pendingInterval: "monthly",
          pendingTier: "low",
        },
        projectedTotal: 300,
        subscriptionStatus: "active",
      };

      expect(actual).toEqual(expected);
    });
  },
);

describe("extractBaseUrl()", () => {
  test("given: a request URL, should: return the base URL", () => {
    const url = new URL("https://example.com/some/path?query=param");

    const actual = extractBaseUrl(url);
    const expected = "http://example.com";

    expect(actual).toEqual(expected);
  });
});

describe("getPlanPrices()", () => {
  test("given: current Stripe prices, should: expose only active prices that match the plan interval", () => {
    const { low, mid } = priceLookupKeysByTierAndInterval;
    const products = [
      createStripeProductWithPrices({
        prices: [
          {
            currency: "usd",
            interval: "month",
            lookupKey: low.monthly,
            unitAmount: 2300,
          },
          {
            currency: "usd",
            interval: "month",
            lookupKey: low.annual,
            unitAmount: 1500,
          },
          { active: false, interval: "year", lookupKey: mid.annual },
        ],
      }),
    ];
    expect(getPlanPrices(products)).toEqual({
      [low.monthly]: { currency: "usd", unitAmount: 2300 },
    });
  });
});

describe("getCreateSubscriptionModalProps()", () => {
  test("should compute modal props from org and products", () => {
    const organization = createOrganizationWithMembershipsAndSubscriptions({
      memberCount: 3,
      stripeSubscriptions: [],
    });
    const products = [
      createStripeProductWithPrices({ maxSeats: 1 }),
      createStripeProductWithPrices({ maxSeats: 10 }),
      createStripeProductWithPrices({ maxSeats: 25 }),
    ];

    const actual = getCreateSubscriptionModalProps(organization, products);
    expect(actual).toEqual({
      createSubscriptionModalProps: {
        currentSeats: 3,
        planLimits: { high: 25, low: 1, mid: 10 },
        planPrices: {},
        termsUrl: "https://example.com/terms",
      },
    });
  });

  test("should handle empty products", () => {
    const organization = createOrganizationWithMembershipsAndSubscriptions({
      memberCount: 2,
      stripeSubscriptions: [],
    });
    const products: ProductsForBillingPage = [];

    const actual = getCreateSubscriptionModalProps(organization, products);
    expect(actual).toEqual({
      createSubscriptionModalProps: {
        currentSeats: 2,
        planLimits: { high: 0, low: 0, mid: 0 },
        planPrices: {},
        termsUrl: "https://example.com/terms",
      },
    });
  });
});

describe("summarizeStripeEvent()", () => {
  test("given: an event with customer details and metadata, should: return only its ID and type", () => {
    const event = createStripeCustomerDeletedEventFactory({
      data: {
        object: createStripeCustomerFactory({
          email: "ada.sentinel@example.com",
          metadata: { internalNote: "sentinel-metadata-secret" },
          name: "Ada Sentinel",
        }),
      },
    });

    const actual = summarizeStripeEvent(event);
    const expected = { id: event.id, type: "customer.deleted" };

    expect(actual).toEqual(expected);
  });

  test.each([
    { event: {}, expected: {}, name: "no ID and no type" },
    {
      event: { id: { nested: "sentinel-nested-id" }, type: "invoice.paid" },
      expected: { type: "invoice.paid" },
      name: "an object-valued ID",
    },
    {
      event: { id: 42, type: { nested: "sentinel-nested-type" } },
      expected: {},
      name: "a numeric ID and an object-valued type",
    },
    { event: { id: null, type: null }, expected: {}, name: "null fields" },
  ])(
    "given: $name, should: omit the fields which are not strings",
    ({ event, expected }) => {
      const actual = summarizeStripeEvent(event);

      expect(actual).toEqual(expected);
      expect(JSON.stringify(actual)).not.toContain("sentinel");
    },
  );
});

describe("toSafeStripeWebhookErrorMessage()", () => {
  const signatureError = (message: string) =>
    new Stripe.errors.StripeSignatureVerificationError(
      "t=1,v1=signature",
      "{}",
      { message },
    );

  test.each([
    "No signatures found with expected scheme",
    "No stripe-signature header value was provided.",
    "No webhook payload was provided.",
    "No webhook secret value was provided. It should start with `whsec_`",
    "Timestamp outside the tolerance zone",
    "Unable to extract timestamp and signatures from header",
  ])(
    "given: the SDK's fixed signature message %s, should: pass it through",
    (message) => {
      expect(toSafeStripeWebhookErrorMessage(signatureError(message))).toEqual(
        `Webhook Error: ${message}`,
      );
    },
  );

  test.each([
    {
      message:
        "Webhook signature verification failed. This request may not have originated from Stripe.\n\nThe signing secret you provided is 23 characters long and ends in `Q7zX`.",
      name: "a diagnostic naming the configured secret's length and ending",
    },
    {
      message:
        "Webhook signature verification failed.\n\nThe SHA-256 hash of the body should end in `efdf8e21`.",
      name: "a diagnostic naming body hashes",
    },
    {
      message:
        "No signatures found matching the expected signature for payload.\n\nNote: The provided signing secret contains whitespace.",
      name: "the mismatch message with a note about the configured secret",
    },
  ])(
    "given: $name, should: return the generic mismatch message",
    ({ message }) => {
      expect(toSafeStripeWebhookErrorMessage(signatureError(message))).toEqual(
        "Webhook Error: No signatures found matching the expected signature for payload.",
      );
    },
  );

  test.each([
    {
      error: new SyntaxError(
        'JSON Parse error: Unexpected identifier "ada.sentinel"',
      ),
      name: "a parse error quoting the body",
    },
    { error: "sentinel-metadata-secret", name: "a thrown string" },
  ])(
    "given: $name, should: return the generic payload message",
    ({ error }) => {
      expect(toSafeStripeWebhookErrorMessage(error)).toEqual(
        "Webhook Error: Invalid payload",
      );
    },
  );
});
