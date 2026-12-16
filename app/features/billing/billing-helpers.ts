// src/billing-helpers.ts
import type { Interval, LookupKey, Tier } from "./billing-constants";
import {
  allTiers,
  priceLookupKeysByTierAndInterval,
} from "./billing-constants";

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
 * @param termsUrl - The deployment’s approved terms URL.
 * @param interval - Optional Stripe recurring billing interval.
 * @returns Plain-text / Markdown message for Stripe Checkout `custom_text.submit.message`.
 */
export function getCheckoutRenewalTermsMessage({
  interval,
  language = "en",
  termsUrl,
}: {
  interval?: StripeBillingInterval;
  language?: string;
  termsUrl: string;
}): string {
  const linkUrl = termsUrl.replaceAll("(", "%28").replaceAll(")", "%29");
  if (language.toLowerCase().startsWith("de")) {
    const cadence = interval
      ? {
          day: "täglich",
          month: "monatlich",
          week: "wöchentlich",
          year: "jährlich",
        }[interval]
      : "zu jedem Abrechnungszeitraum";
    return `Dein Abonnement verlängert sich ${cadence} automatisch zum angegebenen Preis pro Benutzer, bis du kündigst. Kündige jederzeit vor dem nächsten Verlängerungsdatum in den Abrechnungseinstellungen, um weitere Abbuchungen zu vermeiden. Siehe unsere [Nutzungsbedingungen](${linkUrl}).`;
  }
  const cadence = interval
    ? renewalCadenceByInterval[interval]
    : "each billing period";

  return `Your subscription automatically renews ${cadence} at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](${linkUrl}).`;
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

export type PlanPrices = Partial<
  Record<LookupKey, { currency: string; unitAmount: number }>
>;

export function getPlanPrice(
  prices: PlanPrices,
  tier: Tier,
  interval: Interval,
) {
  const price = prices[priceLookupKeysByTierAndInterval[tier][interval]];
  if (!price) return null;
  const formatter = new Intl.NumberFormat("en-US", {
    currency: price.currency,
    style: "currency",
  });
  const amount =
    price.unitAmount /
    10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2);
  const format = new Intl.NumberFormat("en-US", {
    currency: price.currency,
    minimumFractionDigits: 0,
    style: "currency",
  });
  return {
    monthly: format.format(interval === "annual" ? amount / 12 : amount),
    recurring: format.format(amount),
  };
}

export function getPlanDiscount(prices: PlanPrices, tier: Tier) {
  const monthly = prices[priceLookupKeysByTierAndInterval[tier].monthly];
  const annual = prices[priceLookupKeysByTierAndInterval[tier].annual];
  if (
    !monthly ||
    !annual ||
    monthly.currency !== annual.currency ||
    monthly.unitAmount <= 0
  )
    return 0;
  return Math.max(
    0,
    Math.floor(
      (100 * (monthly.unitAmount * 12 - annual.unitAmount)) /
        (monthly.unitAmount * 12),
    ),
  );
}

export function getMaximumPlanDiscount(prices: PlanPrices) {
  return Math.max(...allTiers.map((tier) => getPlanDiscount(prices, tier)));
}
