import type { OrganizationWithMembershipsAndSubscriptions } from "../onboarding/onboarding-helpers.server";
import type { Interval, LookupKey, Tier } from "./billing-constants";
import { allLookupKeys } from "./billing-constants";
import type { StripeSubscriptionSchedulePhaseWithPrice } from "./billing-factories.server";
import type { PlanPrices } from "./billing-helpers";
import { getTierAndIntervalForLookupKey } from "./billing-helpers";
import type { BillingPageProps } from "./billing-page";
import { getBillingTermsUrl } from "./billing-terms.server";
import type { CancelOrModifySubscriptionModalContentProps } from "./cancel-or-modify-subscription-modal-content";
import type { CreateSubscriptionModalContentProps } from "./create-subscription-modal-content";
import type { retrieveProductsFromDatabaseByPriceLookupKeys } from "./stripe-product-model.server";
import type { retrieveLatestStripeSubscriptionWithActiveScheduleAndPhasesByOrganizationId } from "./stripe-subscription-model.server";
import { StripeSubscriptionStatus } from "~/generated/client";

const cancellableSubscriptionStatuses: StripeSubscriptionStatus[] = [
  StripeSubscriptionStatus.active,
  StripeSubscriptionStatus.trialing,
  StripeSubscriptionStatus.past_due,
  StripeSubscriptionStatus.paused,
] as const;

export type StripeSubscriptionData = NonNullable<
  Awaited<
    ReturnType<
      typeof retrieveLatestStripeSubscriptionWithActiveScheduleAndPhasesByOrganizationId
    >
  >
>;

export function mapStripeSubscriptionDataToBillingPageProps({
  now,
  organization,
}: {
  now: Date;
  organization: OrganizationWithMembershipsAndSubscriptions;
}): Omit<BillingPageProps, "createSubscriptionModalProps"> {
  const subscription = organization.stripeSubscriptions[0];

  if (!subscription) {
    return {
      billingEmail: organization.billingEmail,
      cancelAtPeriodEnd: false,
      cancelOrModifySubscriptionModalProps: {
        canCancelSubscription: false,
        currentTier: "high",
        currentTierInterval: "monthly",
        termsUrl: getBillingTermsUrl(),
      },
      currentInterval: "monthly",
      currentMonthlyRatePerUser: 85,
      currentPeriodEnd: organization.trialEnd,
      currentSeats: organization._count.memberships,
      currentTier: "high",
      isEnterprisePlan: false,
      isOnFreeTrial: true,
      maxSeats: 25,
      organizationSlug: organization.slug,
      projectedTotal: Number((85 * organization._count.memberships).toFixed(2)),
      subscriptionStatus: "active",
    };
  }

  const items = subscription.items;

  // 1. Determine the end of the current billing period by taking the max timestamp
  const currentPeriodEnd = new Date(
    Math.max(...items.map((item) => item.currentPeriodEnd.getTime())),
  );

  // 2. Use the first item to derive price, tier, and seats
  // oxlint-disable-next-line typescript/no-non-null-assertion -- check above ensures for null values
  const { price } = items[0]!;

  // 3. Parse max seats from metadata.max_seats (string or number)
  const rawMaxSeats = price.product.maxSeats;
  const maxSeats =
    typeof rawMaxSeats === "string"
      ? Number.parseInt(rawMaxSeats, 10)
      : typeof rawMaxSeats === "number"
        ? rawMaxSeats
        : 1;
  const currentSeats = organization._count.memberships;

  // 4. Compute the per-user rate in dollars
  const cents = price.unitAmount;
  const currentMonthlyRatePerUser = cents / 100;

  // 5. Humanize the tier name (capitalize lookupKey prefix)
  const currentTier = getTierAndIntervalForLookupKey(price.lookupKey).tier;

  // 6. Determine subscriptionStatus
  let subscriptionStatus: "active" | "inactive" | "paused";
  if (subscription.cancelAtPeriodEnd && now > currentPeriodEnd) {
    subscriptionStatus = "paused";
  } else if (
    subscription.status === "active" ||
    subscription.status === "trialing"
  ) {
    subscriptionStatus = "active";
  } else {
    subscriptionStatus = "inactive";
  }

  // 7. Projected total = per-user rate × seats (rounded to 2 decimal places)
  const projectedTotal = Number(
    (currentMonthlyRatePerUser * organization._count.memberships).toFixed(2),
  );

  // 8. Cancel or modify subscription modal props
  const { interval, tier } = getTierAndIntervalForLookupKey(price.lookupKey);
  const cancelOrModifySubscriptionModalProps: Omit<
    CancelOrModifySubscriptionModalContentProps,
    "planPrices"
  > = {
    canCancelSubscription:
      !subscription.cancelAtPeriodEnd &&
      cancellableSubscriptionStatuses.includes(subscription.status),
    currentTier: tier,
    currentTierInterval: interval,
    termsUrl: getBillingTermsUrl(),
  };

  // 9. Pending change
  // 9.1) Grab the upcoming schedule (if any)
  const schedule = subscription.schedule;
  let nextPhase: StripeSubscriptionSchedulePhaseWithPrice | undefined;
  if (schedule) {
    nextPhase = schedule.phases.find(
      (p) => p.startDate.getTime() > now.getTime(),
    );
  }

  // 9.2) If there’s a nextPhase, derive its price & quantity
  let pendingTier: Tier | undefined;
  let pendingInterval: Interval | undefined;
  if (nextPhase) {
    const { interval, tier } = getTierAndIntervalForLookupKey(
      nextPhase.price.lookupKey,
    );
    pendingTier = tier;
    pendingInterval = interval;
  }

  return {
    billingEmail: organization.billingEmail,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    cancelOrModifySubscriptionModalProps,
    currentInterval: interval,
    currentMonthlyRatePerUser,
    currentPeriodEnd,
    currentSeats,
    currentTier,
    isEnterprisePlan: false,
    isOnFreeTrial: false,
    maxSeats,
    organizationSlug: organization.slug,
    pendingChange: nextPhase
      ? {
          pendingChangeDate: nextPhase.startDate,
          // oxlint-disable-next-line typescript/no-non-null-assertion -- check above ensures for null values
          pendingInterval: pendingInterval!,
          // oxlint-disable-next-line typescript/no-non-null-assertion -- check above ensures for null values
          pendingTier: pendingTier!,
        }
      : undefined,
    projectedTotal,
    subscriptionStatus,
  };
}

/**
 * Extracts the base URL from a request URL.
 *
 * @param requestUrl - The request URL.
 * @returns The base URL.
 */
export const extractBaseUrl = (url: URL) =>
  `${process.env.NODE_ENV === "production" ? "https:" : "http:"}//${url.host}`;

export type ProductsForBillingPage = Awaited<
  ReturnType<typeof retrieveProductsFromDatabaseByPriceLookupKeys>
>;

export function getCreateSubscriptionModalProps(
  organization: OrganizationWithMembershipsAndSubscriptions,
  products: ProductsForBillingPage,
): { createSubscriptionModalProps: CreateSubscriptionModalContentProps } {
  const [low = 0, mid = 0, high = 0] = products
    .map(({ maxSeats }) => maxSeats)
    .toSorted((a, b) => a - b);

  return {
    createSubscriptionModalProps: {
      currentSeats: organization._count.memberships,
      planLimits: { high, low, mid },
      planPrices: getPlanPrices(products),
      termsUrl: getBillingTermsUrl(),
    },
  };
}

export function getPlanPrices(products: ProductsForBillingPage): PlanPrices {
  return Object.fromEntries(
    products.flatMap((product) =>
      product.prices.flatMap((price) => {
        if (
          !product.active ||
          !price.active ||
          !allLookupKeys.includes(price.lookupKey as LookupKey)
        )
          return [];
        const { interval } = getTierAndIntervalForLookupKey(price.lookupKey);
        if (price.interval !== (interval === "annual" ? "year" : "month"))
          return [];
        return [
          [
            price.lookupKey,
            { currency: price.currency, unitAmount: price.unitAmount },
          ],
        ];
      }),
    ),
  );
}

/**
 * Copies a Stripe event's ID and type for diagnostics, and nothing else, so a
 * log never receives the event's body, customer details, or metadata. Fields
 * which are not strings are left out.
 */
export const summarizeStripeEvent = ({
  id,
  type,
}: {
  id?: unknown;
  type?: unknown;
}): { id?: string; type?: string } => ({
  ...(typeof id === "string" && { id }),
  ...(typeof type === "string" && { type }),
});

const safeSignatureMessages = new Set([
  "No signatures found with expected scheme",
  "No stripe-signature header value was provided.",
  "No webhook payload was provided.",
  "No webhook secret value was provided. It should start with `whsec_`",
  "Timestamp outside the tolerance zone",
  "Unable to extract timestamp and signatures from header",
]);

const signatureMismatchMessage =
  "No signatures found matching the expected signature for payload.";

/**
 * Turns an error from verifying a Stripe webhook into a message the route may
 * send to whoever made the request.
 *
 * Since stripe 23.2, a failed signature check can describe the configured
 * signing secret's length and last four characters, prompted by fields the
 * caller controls in the `stripe-signature` header. So only the SDK's fixed
 * messages pass through. Every other signature failure becomes the generic
 * mismatch message, and every other error, such as a body which is not JSON,
 * becomes a generic payload message.
 */
export const toSafeStripeWebhookErrorMessage = (error: unknown) => {
  const isSignatureError =
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "StripeSignatureVerificationError";

  if (!isSignatureError) return "Webhook Error: Invalid payload";

  const message = "message" in error ? error.message : undefined;

  return `Webhook Error: ${
    typeof message === "string" && safeSignatureMessages.has(message)
      ? message
      : signatureMismatchMessage
  }`;
};
