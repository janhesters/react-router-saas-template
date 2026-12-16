/* oxlint-disable typescript/no-non-null-assertion -- Checks ensure for null values */
import { IconCheck } from "@tabler/icons-react";
import type { ComponentProps, FormEvent } from "react";
import { useId, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Form, href, Link, useNavigation } from "react-router";

import type { Interval, Tier } from "./billing-constants";
import {
  OPEN_CHECKOUT_SESSION_INTENT,
  priceLookupKeysByTierAndInterval,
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
import { Checkbox } from "~/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
} from "~/components/ui/field";
import { Separator } from "~/components/ui/separator";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export type CreateSubscriptionModalContentProps = {
  /** how many seats your org is currently using */
  currentSeats: number;
  /** max seats per tier (e.g. { low: 1, mid: 10, high: 25 }) */
  planLimits: Record<Tier, number>;
  planPrices: PlanPrices;
  termsUrl: string | null;
};

export function CreateSubscriptionModalContent({
  currentSeats,
  planLimits,
  planPrices,
  termsUrl,
}: CreateSubscriptionModalContentProps) {
  const { t } = useTranslation("billing", { keyPrefix: "pricing" });
  const { t: tModal } = useTranslation("billing", {
    keyPrefix: "noCurrentPlanModal",
  });
  const [billingPeriod, setBillingPeriod] = useState("annual");
  const [hasAutoRenewalConsent, setHasAutoRenewalConsent] = useState(false);
  const [showConsentError, setShowConsentError] = useState(false);
  const consentCheckboxId = useId();
  const consentErrorId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!termsUrl || !hasAutoRenewalConsent) {
      event.preventDefault();
      setShowConsentError(true);
    }
  };

  const navigation = useNavigation();
  const isSubmitting =
    navigation.formData?.get("intent") === OPEN_CHECKOUT_SESSION_INTENT;
  const isSubscribingToLowMonthlyPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.low.monthly;
  const isSubscribingToMidMonthlyPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.mid.monthly;
  const isSubscribingToHighMonthlyPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.high.monthly;
  const isSubscribingToLowAnnualPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.low.annual;
  const isSubscribingToMidAnnualPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.mid.annual;
  const isSubscribingToHighAnnualPlan =
    navigation.formData?.get("lookupKey") ===
    priceLookupKeysByTierAndInterval.high.annual;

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
    interval: Interval,
    tier: Tier,
  ): Partial<ComponentProps<typeof Button>> => {
    const isSubscribing = {
      "annual-high": isSubscribingToHighAnnualPlan,
      "annual-low": isSubscribingToLowAnnualPlan,
      "annual-mid": isSubscribingToMidAnnualPlan,
      "monthly-high": isSubscribingToHighMonthlyPlan,
      "monthly-low": isSubscribingToLowMonthlyPlan,
      "monthly-mid": isSubscribingToMidMonthlyPlan,
    }[`${interval}-${tier}`];

    return {
      children: isSubscribing ? (
        <>
          <Spinner />
          {tModal("tierCardBusy")}
        </>
      ) : (
        tModal("tierCardCta")
      ),
      disabled:
        !termsUrl ||
        !getPlanPrice(planPrices, tier, interval) ||
        isSubscribing ||
        planLimits[tier] < currentSeats,
      name: "lookupKey",
      value: priceLookupKeysByTierAndInterval[tier][interval],
    };
  };

  // figure out which tiers can’t cover your seats:
  const unavailable = (["low", "mid", "high"] as Tier[]).filter(
    (tier) => planLimits[tier] < currentSeats,
  );

  return (
    <Form method="post" onSubmit={handleSubmit} replace>
      {unavailable.length > 0 && (
        <Alert className="mb-4">
          <AlertTitle>{tModal("disabledPlansAlert.title")}</AlertTitle>

          <AlertDescription>
            {unavailable.length === 1
              ? tModal("disabledPlansAlert.descriptionSingular", {
                  currentSeats,
                  planCapacity: planLimits[unavailable[0]!],
                  planTitle: t(`plans.${unavailable[0]!}.title`),
                })
              : tModal("disabledPlansAlert.descriptionPlural", {
                  currentSeats,
                  plan1Capacity: planLimits[unavailable[0]!],
                  plan1Title: t(`plans.${unavailable[0]!}.title`),
                  plan2Capacity: planLimits[unavailable[1]!],
                  plan2Title: t(`plans.${unavailable[1]!}.title`),
                })}
          </AlertDescription>
        </Alert>
      )}

      <fieldset disabled={isSubmitting}>
        <input
          name="intent"
          type="hidden"
          value={OPEN_CHECKOUT_SESSION_INTENT}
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

          {termsUrl ? (
            <div className="mb-4 rounded-lg border bg-muted/40 p-3">
              <Field
                data-invalid={showConsentError || undefined}
                orientation="horizontal"
              >
                <Checkbox
                  aria-describedby={
                    showConsentError ? consentErrorId : undefined
                  }
                  aria-invalid={showConsentError || undefined}
                  checked={hasAutoRenewalConsent}
                  id={consentCheckboxId}
                  name="autoRenewalConsent"
                  onCheckedChange={(checked) => {
                    const isChecked = checked === true;
                    setHasAutoRenewalConsent(isChecked);
                    if (isChecked) {
                      setShowConsentError(false);
                    }
                  }}
                  value="on"
                />

                <FieldContent>
                  <FieldLabel
                    className="inline font-normal"
                    htmlFor={consentCheckboxId}
                  >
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
                      i18nKey="noCurrentPlanModal.autoRenewalConsentLabel"
                      ns="billing"
                    />
                  </FieldLabel>

                  {showConsentError && (
                    <FieldError id={consentErrorId}>
                      {tModal("autoRenewalConsentRequired")}
                    </FieldError>
                  )}
                </FieldContent>
              </Field>
            </div>
          ) : (
            <Alert className="mb-4">
              <AlertDescription>{t("checkoutUnavailable")}</AlertDescription>
            </Alert>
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
                      type="submit"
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
                      type="submit"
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
                      type="submit"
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
                      {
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
                      }

                      {lowDiscount > 0 && (
                        <OfferBadge>-{lowDiscount}%</OfferBadge>
                      )}
                    </TierCardPrice>

                    <TierCardDescription>
                      {t("plans.low.description")}
                    </TierCardDescription>

                    <Button
                      className="w-full"
                      type="submit"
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
                      type="submit"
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
                      type="submit"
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
                    <TierCardTitle>{t("plans.enterprise.title")}</TierCardTitle>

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
  );
}
