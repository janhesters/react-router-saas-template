import { IconCheck } from "@tabler/icons-react";
import type { ComponentProps, MouseEventHandler } from "react";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Form, href, Link } from "react-router";

import type { Interval, Tier } from "./billing-constants";
import {
  priceLookupKeysByTierAndInterval,
  SWITCH_SUBSCRIPTION_INTENT,
} from "./billing-constants";
import type { PlanPrices } from "./billing-helpers";
import {
  getPlanPrice,
  getPlanDiscount,
  getMaximumPlanDiscount,
} from "./billing-helpers";
import {
  FeatureListItem,
  FeaturesList,
  FeaturesListTitle,
  OfferBadge,
  TierCard,
  TierCardContent,
  TierCardDescription,
  TierCardHeader,
  TierCardPrice,
  TierCardTitle,
  TierContainer,
  TierGrid,
  TierRenewalTerms,
} from "./pricing";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Badge } from "~/components/ui/badge";
import { Button, buttonVariants } from "~/components/ui/button";
import { Separator } from "~/components/ui/separator";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export type CancelOrModifySubscriptionModalContentProps = {
  canCancelSubscription: boolean;
  currentTier: Tier | "enterprise";
  currentTierInterval: Interval;
  isSwitchingToHigh?: boolean;
  isSwitchingToLow?: boolean;
  isSwitchingToMid?: boolean;
  onCancelSubscriptionClick?: MouseEventHandler<HTMLButtonElement>;
  planPrices: PlanPrices;
  termsUrl: string | null;
};

export function CancelOrModifySubscriptionModalContent({
  canCancelSubscription = false,
  currentTier,
  currentTierInterval,
  isSwitchingToHigh = false,
  isSwitchingToLow = false,
  isSwitchingToMid = false,
  onCancelSubscriptionClick,
  planPrices,
  termsUrl,
}: CancelOrModifySubscriptionModalContentProps) {
  const { t } = useTranslation("billing", { keyPrefix: "pricing" });
  const { t: tModal } = useTranslation("billing", {
    keyPrefix: "billingPage.pricingModal",
  });
  const [billingPeriod, setBillingPeriod] = useState("annual");

  const isSubmitting =
    isSwitchingToLow || isSwitchingToMid || isSwitchingToHigh;

  // TODO: change to "Tier" - high, low, mid, enterprise
  const lowMonthlyPrice = getPlanPrice(planPrices, "low", "monthly");
  const lowAnnualPrice = getPlanPrice(planPrices, "low", "annual");
  const lowDiscount = getPlanDiscount(planPrices, "low");
  const midMonthlyPrice = getPlanPrice(planPrices, "mid", "monthly");
  const midAnnualPrice = getPlanPrice(planPrices, "mid", "annual");
  const midDiscount = getPlanDiscount(planPrices, "mid");
  const highMonthlyPrice = getPlanPrice(planPrices, "high", "monthly");
  const highAnnualPrice = getPlanPrice(planPrices, "high", "annual");
  const highDiscount = getPlanDiscount(planPrices, "high");
  const maximumDiscount = getMaximumPlanDiscount(planPrices);

  const getFeatures = (key: string): string[] =>
    t(`plans.${key}.features`, "", { returnObjects: true }) as string[];

  const getButtonProps = (
    interval: "monthly" | "annual",
    tier: "low" | "mid" | "high",
  ): Partial<ComponentProps<typeof Button>> => {
    if (!getPlanPrice(planPrices, tier, interval)) {
      return { children: t("planUnavailable"), disabled: true };
    }
    const isCurrentTier = tier === currentTier;
    const isUpgrade =
      (currentTier === "low" && (tier === "mid" || tier === "high")) ||
      (currentTier === "mid" && tier === "high");

    // flags for in-flight actions
    const switchingToThisTier =
      (tier === "low" && isSwitchingToLow) ||
      (tier === "mid" && isSwitchingToMid) ||
      (tier === "high" && isSwitchingToHigh);

    // 1. If this is the current tier but only the billing interval is different
    if (isCurrentTier) {
      if (interval !== currentTierInterval) {
        return interval === "annual"
          ? { children: tModal("switchToAnnualButton") }
          : {
              children: tModal("switchToMonthlyButton"),
              variant: "outline",
            };
      }
      return {
        children: tModal("currentPlan"),
        disabled: true,
        variant: "outline",
      };
    }

    // 2. If we’re already submitting a switch for this tier, show spinner + appropriate label
    if (switchingToThisTier) {
      const label = isUpgrade ? (
        <>
          <Spinner />
          {tModal("upgrading")}
        </>
      ) : (
        <>
          <Spinner />
          {tModal("downgrading")}
        </>
      );

      return { children: label, ...(isUpgrade ? {} : { variant: "outline" }) };
    }

    // 3. Default static buttons for upgrade vs downgrade
    return isUpgrade
      ? { children: tModal("upgradeButton"), disabled: isSubmitting }
      : { children: tModal("downgradeButton"), variant: "outline" };
  };

  return (
    <>
      <Form method="post" replace>
        <fieldset disabled={isSubmitting}>
          <input
            name="intent"
            type="hidden"
            value={SWITCH_SUBSCRIPTION_INTENT}
          />

          <Tabs onValueChange={setBillingPeriod} value={billingPeriod}>
            <div className="mb-4 flex flex-col items-center gap-3 sm:flex-row md:mb-2">
              <TabsList>
                <TabsTrigger value="monthly">{t("monthly")}</TabsTrigger>
                <TabsTrigger value="annual">{t("annual")}</TabsTrigger>
              </TabsList>

              {billingPeriod === "monthly" && maximumDiscount > 0 && (
                <p className="text-sm text-primary">
                  {t("saveAnnually", { discount: maximumDiscount })}
                </p>
              )}
            </div>

            {termsUrl && (
              <p className="mb-4 text-xs text-muted-foreground">
                <Trans
                  components={{
                    tos: (
                      <a
                        className="underline underline-offset-4 hover:text-primary"
                        href={termsUrl}
                      >
                        {t("termsOfService")}
                      </a>
                    ),
                  }}
                  i18nKey="billingPage.pricingModal.renewalNotice"
                  ns="billing"
                />
              </p>
            )}

            <TabsContent value="monthly">
              <TierContainer>
                <TierGrid>
                  {/* Low Tier */}
                  <TierCard>
                    <TierCardHeader>
                      <TierCardTitle>{t("plans.low.title")}</TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: lowMonthlyPrice?.monthly ?? "—" }}
                        />
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.low.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.low.monthly}
                        {...getButtonProps("monthly", "low")}
                      />

                      <TierRenewalTerms>
                        {lowMonthlyPrice
                          ? t("renewalTermsMonthly", {
                              monthlyPrice: lowMonthlyPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.low.featuresTitle")}
                      </FeaturesListTitle>
                      <FeaturesList>
                        {getFeatures("low").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>

                  {/* Mid Tier */}
                  <TierCard>
                    <TierCardHeader>
                      <TierCardTitle>{t("plans.mid.title")}</TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: midMonthlyPrice?.monthly ?? "—" }}
                        />
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.mid.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.mid.monthly}
                        {...getButtonProps("monthly", "mid")}
                      />

                      <TierRenewalTerms>
                        {midMonthlyPrice
                          ? t("renewalTermsMonthly", {
                              monthlyPrice: midMonthlyPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.mid.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("mid").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>

                  {/* High Tier */}
                  <TierCard className="-mt-1.5" variant="featured">
                    <TierCardHeader>
                      <TierCardTitle tone="primary">
                        {t("plans.high.title")}
                        <Badge>{t("mostPopular")}</Badge>
                      </TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: highMonthlyPrice?.monthly ?? "—" }}
                        />
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.high.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.high.monthly}
                        {...getButtonProps("monthly", "high")}
                      />

                      <TierRenewalTerms>
                        {highMonthlyPrice
                          ? t("renewalTermsMonthly", {
                              monthlyPrice: highMonthlyPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.high.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("high").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>
                </TierGrid>
              </TierContainer>
            </TabsContent>

            <TabsContent value="annual">
              <TierContainer>
                <TierGrid className="@6xl/tiers:grid-cols-4">
                  {/* Low Tier */}
                  <TierCard>
                    <TierCardHeader>
                      <TierCardTitle>{t("plans.low.title")}</TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: lowAnnualPrice?.monthly ?? "—" }}
                        />

                        {lowDiscount > 0 && (
                          <OfferBadge>-{lowDiscount}%</OfferBadge>
                        )}
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.low.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.low.annual}
                        {...getButtonProps("annual", "low")}
                      />

                      <TierRenewalTerms>
                        {lowAnnualPrice
                          ? t("renewalTermsAnnual", {
                              annualPrice: lowAnnualPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.low.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("low").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>

                  {/* Mid Tier */}
                  <TierCard>
                    <TierCardHeader>
                      <TierCardTitle>{t("plans.mid.title")}</TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: midAnnualPrice?.monthly ?? "—" }}
                        />

                        {midDiscount > 0 && (
                          <OfferBadge>-{midDiscount}%</OfferBadge>
                        )}
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.mid.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.mid.annual}
                        {...getButtonProps("annual", "mid")}
                      />

                      <TierRenewalTerms>
                        {midAnnualPrice
                          ? t("renewalTermsAnnual", {
                              annualPrice: midAnnualPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.mid.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("mid").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>

                  {/* High Tier */}
                  <TierCard className="-mt-1.5" variant="featured">
                    <TierCardHeader>
                      <TierCardTitle tone="primary">
                        {t("plans.high.title")}
                        <Badge>{t("mostPopular")}</Badge>
                      </TierCardTitle>

                      <TierCardPrice>
                        <Trans
                          components={{
                            1: (
                              <span className="text-sm font-normal text-muted-foreground" />
                            ),
                          }}
                          i18nKey="pricing.price"
                          ns="billing"
                          values={{ price: highAnnualPrice?.monthly ?? "—" }}
                        />

                        {highDiscount > 0 && (
                          <OfferBadge>-{highDiscount}%</OfferBadge>
                        )}
                      </TierCardPrice>

                      <TierCardDescription>
                        {t("plans.high.description")}
                      </TierCardDescription>

                      <Button
                        className="w-full"
                        name="lookupKey"
                        type="submit"
                        value={priceLookupKeysByTierAndInterval.high.annual}
                        {...getButtonProps("annual", "high")}
                      />

                      <TierRenewalTerms>
                        {highAnnualPrice
                          ? t("renewalTermsAnnual", {
                              annualPrice: highAnnualPrice.recurring,
                            })
                          : t("planUnavailable")}
                      </TierRenewalTerms>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.high.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("high").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>

                  {/* Enterprise Tier */}
                  <TierCard className="@4xl/tiers:col-start-2 @6xl/tiers:col-start-auto">
                    <TierCardHeader>
                      <TierCardTitle>
                        {t("plans.enterprise.title")}
                      </TierCardTitle>

                      <TierCardPrice>{t("custom")}</TierCardPrice>

                      <TierCardDescription>
                        {t("plans.enterprise.description")}
                      </TierCardDescription>

                      <Link
                        className={buttonVariants({ className: "w-full" })}
                        to={href("/contact-sales")}
                      >
                        {t("plans.enterprise.cta")}
                      </Link>
                    </TierCardHeader>

                    <Separator />

                    <TierCardContent>
                      <FeaturesListTitle>
                        {t("plans.enterprise.featuresTitle")}
                      </FeaturesListTitle>

                      <FeaturesList>
                        {getFeatures("enterprise").map((feature) => (
                          <FeatureListItem key={feature}>
                            <IconCheck />
                            {feature}
                          </FeatureListItem>
                        ))}
                      </FeaturesList>
                    </TierCardContent>
                  </TierCard>
                </TierGrid>
              </TierContainer>
            </TabsContent>
          </Tabs>
        </fieldset>
      </Form>

      {canCancelSubscription && (
        <>
          <Separator />

          <div className="@container/alert">
            <Alert className="flex flex-col gap-2 @5xl/alert:block">
              <AlertTitle>
                {tModal("cancelSubscriptionBanner.title")}
              </AlertTitle>

              <AlertDescription>
                {tModal("cancelSubscriptionBanner.description")}
              </AlertDescription>

              <Button
                className="@5xl/alert:absolute @5xl/alert:top-1/2 @5xl/alert:right-3 @5xl/alert:-translate-y-1/2"
                disabled={isSubmitting}
                onClick={onCancelSubscriptionClick}
                shadow="none"
                type="button"
                variant="outline"
              >
                {tModal("cancelSubscriptionBanner.button")}
              </Button>
            </Alert>
          </div>
        </>
      )}
    </>
  );
}
