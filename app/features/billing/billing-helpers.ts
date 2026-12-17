// src/billing-helpers.ts
import type { Interval, Tier } from "./billing-constants";
import { priceLookupKeysByTierAndInterval } from "./billing-constants";

export type StripeBillingInterval = "day" | "month" | "week" | "year";

const renewalCadenceByInterval: Record<StripeBillingInterval, string> = {
  day: "daily",
  month: "monthly",
  week: "weekly",
  year: "annually",
};

/**
 * Builds the California Automatic Renewal Law (Cal. Bus. & Prof. Code § 17602)
 * disclosure displayed next to the final Stripe Checkout submit button.
 *
 * @param baseUrl - Your app's public URL (e.g. `https://app.example.com`).
 * @param interval - Optional Stripe recurring billing interval.
 * @returns Plain-text / Markdown message for Stripe Checkout `custom_text.submit.message`.
 */
export function getCheckoutRenewalTermsMessage({
  baseUrl,
  interval,
}: {
  baseUrl: string;
  interval?: StripeBillingInterval;
}): string {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  const termsUrl = `${normalizedBaseUrl}/terms-of-service`;
  const cadence = interval
    ? renewalCadenceByInterval[interval]
    : "each billing period";

  return `Your subscription automatically renews ${cadence} at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](${termsUrl}).`;
}

/**
 * Given one of your lookup‐keys (e.g. 'monthly_hobby_planv2'),
 * returns its associated tier and interval, or throws if the key is not found.
 *
 * @param lookupKey - The lookup key to look up.
 * @returns An object with `tier` and `interval`.
 * @throws If no entry matches the given `lookupKey`.
 */
export function getTierAndIntervalForLookupKey(lookupKey: string): {
  interval: Interval;
  tier: Tier;
} {
  for (const [tier, intervals] of Object.entries(
    priceLookupKeysByTierAndInterval,
  ) as [Tier, (typeof priceLookupKeysByTierAndInterval)[Tier]][]) {
    for (const [interval, key] of Object.entries(intervals) as [
      Interval,
      string,
    ][]) {
      if (key === lookupKey) {
        return { interval, tier };
      }
    }
  }

  throw new Error(`Invalid lookup key: ${lookupKey}`);
}
