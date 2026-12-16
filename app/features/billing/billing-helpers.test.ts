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
      baseUrl: "https://app.example.com/",
      interval: "year",
    });
    const expected =
      "Your subscription automatically renews annually at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://app.example.com/terms-of-service).";

    expect(actual).toEqual(expected);
  });

  test("given: a monthly interval, should: describe monthly auto-renewal", () => {
    const actual = getCheckoutRenewalTermsMessage({
      baseUrl: "https://app.example.com",
      interval: "month",
    });
    const expected =
      "Your subscription automatically renews monthly at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://app.example.com/terms-of-service).";

    expect(actual).toEqual(expected);
  });

  test("given: no interval, should: fall back to generic billing period phrasing", () => {
    const actual = getCheckoutRenewalTermsMessage({
      baseUrl: "https://app.example.com",
    });
    const expected =
      "Your subscription automatically renews each billing period at the stated per-seat rate until you cancel. Cancel anytime in Billing settings before your next renewal date to stop future charges. See our [Terms of Service](https://app.example.com/terms-of-service).";

    expect(actual).toEqual(expected);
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
