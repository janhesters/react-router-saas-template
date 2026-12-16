import { priceLookupKeysByTierAndInterval } from "~/features/billing/billing-constants";
import type { PlanPrices } from "~/features/billing/billing-helpers";

const { high, low, mid } = priceLookupKeysByTierAndInterval;
export const TEST_PLAN_PRICES = {
  [high.annual]: { currency: "usd", unitAmount: 54_000 },
  [high.monthly]: { currency: "usd", unitAmount: 5500 },
  [low.annual]: { currency: "usd", unitAmount: 18_000 },
  [low.monthly]: { currency: "usd", unitAmount: 1700 },
  [mid.annual]: { currency: "usd", unitAmount: 30_000 },
  [mid.monthly]: { currency: "usd", unitAmount: 3000 },
} satisfies PlanPrices;
