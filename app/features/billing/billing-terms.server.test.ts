import { describe, expect, test, vi } from "vitest";

import { getBillingTermsUrl } from "./billing-terms.server";

describe("getBillingTermsUrl()", () => {
  test.each([
    undefined,
    "",
    "  ",
    "/terms",
    "http://example.com/terms",
    "https://user:password@example.com/terms",
    "https://",
    "javascript:alert(1)",
  ])(
    "given: unavailable or invalid configuration %s, should: return null",
    (value) => {
      vi.stubEnv("BILLING_TERMS_URL", value);
      try {
        expect(getBillingTermsUrl()).toEqual(null);
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  test("given: an approved HTTPS URL, should: return the configured terms including the query and fragment", () => {
    vi.stubEnv(
      "BILLING_TERMS_URL",
      " https://example.com/legal?version=2#terms ",
    );
    try {
      expect(getBillingTermsUrl()).toEqual(
        "https://example.com/legal?version=2#terms",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
