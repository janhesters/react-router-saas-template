// tests/billing-helpers.test.ts
import { describe, expect, test } from "vitest";

import type { Interval, Tier } from "./billing-constants";
import { priceLookupKeysByTierAndInterval } from "./billing-constants";
import {
  getCheckoutRenewalTermsMessage,
  getTierAndIntervalForLookupKey,
} from "./billing-helpers";

describe("getCheckoutRenewalTermsMessage()", () => {
  test("given: an annual interval, should: describe annual auto-renewal, cancellation, and link to terms of service", () => {
    const actual = getCheckoutRenewalTermsMessage({
      interval: "year",
      termsUrl: "https://example.com/terms",
    });
    const expected =
      "Your subscription automatically renews annually at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://example.com/terms).";

    expect(actual).toEqual(expected);
  });

  test("given: a monthly interval, should: describe monthly auto-renewal", () => {
    const actual = getCheckoutRenewalTermsMessage({
      interval: "month",
      termsUrl: "https://example.com/terms",
    });
    const expected =
      "Your subscription automatically renews monthly at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://example.com/terms).";

    expect(actual).toEqual(expected);
  });

  test("given: no interval, should: fall back to generic billing period phrasing", () => {
    const actual = getCheckoutRenewalTermsMessage({
      termsUrl: "https://example.com/terms",
    });
    const expected =
      "Your subscription automatically renews each billing period at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://example.com/terms).";

    expect(actual).toEqual(expected);
  });
  test("given: a German monthly subscriber, should: provide the German renewal and cancellation disclosure", () => {
    const actual = getCheckoutRenewalTermsMessage({
      interval: "month",
      language: "de",
      termsUrl: "https://example.com/terms",
    });
    expect(actual).toContain("monatlich automatisch");
    expect(actual).toContain("Abrechnungseinstellungen");
    expect(actual).toContain(
      "[Nutzungsbedingungen](https://example.com/terms)",
    );
  });
});

describe("getTierAndIntervalForLookupKey()", () => {
  const validCases: [string, Tier, Interval][] = [
    [priceLookupKeysByTierAndInterval.low.monthly, "low", "monthly"],
    [priceLookupKeysByTierAndInterval.low.annual, "low", "annual"],
    [priceLookupKeysByTierAndInterval.mid.monthly, "mid", "monthly"],
    [priceLookupKeysByTierAndInterval.mid.annual, "mid", "annual"],
    [priceLookupKeysByTierAndInterval.high.monthly, "high", "monthly"],
    [priceLookupKeysByTierAndInterval.high.annual, "high", "annual"],
  ];

  test.each(validCases)(
    'given lookupKey="%s", returns { tier: "%s", interval: "%s" }',
    (lookupKey, tier, interval) => {
      const actual = getTierAndIntervalForLookupKey(lookupKey);
      expect(actual).toEqual({ interval, tier });
    },
  );

  test("unknown lookupKey throws an “Invalid lookup key” error", () => {
    expect(() => getTierAndIntervalForLookupKey("not-a-real-key")).toThrow(
      /Invalid lookup key/,
    );
  });
});
