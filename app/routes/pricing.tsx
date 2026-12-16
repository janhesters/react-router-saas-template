import { IconCheck } from "@tabler/icons-react";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { href, Link } from "react-router";
import { useHydrated } from "remix-utils/use-hydrated";

import type { Route } from "./+types/pricing";
import { Badge } from "~/components/ui/badge";
import { Button, buttonVariants } from "~/components/ui/button";
import { Separator } from "~/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { allLookupKeys } from "~/features/billing/billing-constants";
import {
  getPlanPrice,
  getPlanDiscount,
} from "~/features/billing/billing-helpers";
import { getPlanPrices } from "~/features/billing/billing-helpers.server";
import { getBillingTermsUrl } from "~/features/billing/billing-terms.server";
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
} from "~/features/billing/pricing";
import { retrieveProductsFromDatabaseByPriceLookupKeys } from "~/features/billing/stripe-product-model.server";
import { Footer } from "~/features/landing/footer";
import { Header } from "~/features/landing/header";
import { getInstance } from "~/features/localization/i18next-middleware.server";

export async function loader({ context }: Route.LoaderArgs) {
  const i18n = getInstance(context);
  const products = await retrieveProductsFromDatabaseByPriceLookupKeys([
    ...allLookupKeys,
  ]);
  return {
    pageTitle: i18n.t("billing:pricingPage.pageTitle"),
    planPrices: getPlanPrices(products),
    termsUrl: getBillingTermsUrl(),
  };
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export default function PricingRoute({
  loaderData: { planPrices, termsUrl },
}: Route.ComponentProps) {
  const { t } = useTranslation("billing", { keyPrefix: "pricing" });
  const { t: tPage } = useTranslation("billing", { keyPrefix: "pricingPage" });
  const [billingPeriod, setBillingPeriod] = useState("annual");
  const hydrated = useHydrated();

  const midMonthlyPrice = getPlanPrice(planPrices, "mid", "monthly");
  const midAnnualPrice = getPlanPrice(planPrices, "mid", "annual");
  const midDiscount = getPlanDiscount(planPrices, "mid");
  const highMonthlyPrice = getPlanPrice(planPrices, "high", "monthly");
  const highAnnualPrice = getPlanPrice(planPrices, "high", "annual");
  const highDiscount = getPlanDiscount(planPrices, "high");
  const maximumDiscount = Math.max(midDiscount, highDiscount);

  const getFeatures = (key: string): string[] =>
    t(`plans.${key}.features`, "", { returnObjects: true }) as string[];

  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-6 py-24 sm:py-32 lg:px-8 lg:py-48">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h1 className="text-primary">{tPage("pageTitle")}</h1>

          <h2 className="mt-2 text-4xl font-bold sm:text-5xl">
            {tPage("pricingHeading")}
          </h2>

          <p className="mt-6 text-lg text-pretty text-muted-foreground">
            {tPage("pageDescription")}
          </p>
        </div>

        {!termsUrl && (
          <p className="mb-4 text-center text-sm text-muted-foreground">
            {t("checkoutUnavailable")}
          </p>
        )}

        <Tabs onValueChange={setBillingPeriod} value={billingPeriod}>
          <div className="mb-4 flex flex-col items-center gap-3 sm:flex-row md:mb-2">
            <TabsList>
              <TabsTrigger disabled={!hydrated} value="monthly">
                {t("monthly")}
              </TabsTrigger>

              <TabsTrigger disabled={!hydrated} value="annual">
                {t("annual")}
              </TabsTrigger>
            </TabsList>

            {billingPeriod === "monthly" && maximumDiscount > 0 && (
              <p className="text-sm text-primary">
                {t("saveAnnually", { discount: maximumDiscount })}
              </p>
            )}
          </div>

          <TabsContent value="monthly">
            <TierContainer>
              <TierGrid>
                <TierCard>
                  <TierCardHeader>
                    <TierCardTitle>{t("plans.low.title")}</TierCardTitle>

                    <TierCardPrice>{t("free")}</TierCardPrice>

                    <TierCardDescription>
                      {t("plans.low.description")}
                    </TierCardDescription>

                    <Link
                      className={buttonVariants({ className: "w-full" })}
                      to={href("/register")}
                    >
                      {t("plans.low.cta")}
                    </Link>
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
                      disabled={!termsUrl || !midMonthlyPrice}
                    >
                      {t("plans.mid.cta")}
                    </Button>

                    <TierRenewalTerms>
                      {midMonthlyPrice
                        ? t("trialRenewalTermsMonthly", {
                            monthlyPrice: midMonthlyPrice.recurring,
                          })
                        : t("planUnavailable")}
                      {termsUrl && (
                        <>
                          {" "}
                          <a
                            className="underline underline-offset-4 hover:text-primary"
                            href={termsUrl}
                          >
                            {t("termsOfService")}
                          </a>
                        </>
                      )}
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

                <TierCard variant="featured">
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
                      disabled={!termsUrl || !highMonthlyPrice}
                    >
                      {t("plans.high.cta")}
                    </Button>

                    <TierRenewalTerms>
                      {highMonthlyPrice
                        ? t("trialRenewalTermsMonthly", {
                            monthlyPrice: highMonthlyPrice.recurring,
                          })
                        : t("planUnavailable")}
                      {termsUrl && (
                        <>
                          {" "}
                          <a
                            className="underline underline-offset-4 hover:text-primary"
                            href={termsUrl}
                          >
                            {t("termsOfService")}
                          </a>
                        </>
                      )}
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
                <TierCard>
                  <TierCardHeader>
                    <TierCardTitle>{t("plans.low.title")}</TierCardTitle>

                    <TierCardPrice>{t("free")}</TierCardPrice>

                    <TierCardDescription>
                      {t("plans.low.description")}
                    </TierCardDescription>

                    <Link
                      className={buttonVariants({ className: "w-full" })}
                      to={href("/register")}
                    >
                      {t("plans.low.cta")}
                    </Link>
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
                      disabled={!termsUrl || !midAnnualPrice}
                    >
                      {t("plans.mid.cta")}
                    </Button>

                    <TierRenewalTerms>
                      {midAnnualPrice
                        ? t("trialRenewalTermsAnnual", {
                            annualPrice: midAnnualPrice.recurring,
                          })
                        : t("planUnavailable")}
                      {termsUrl && (
                        <>
                          {" "}
                          <a
                            className="underline underline-offset-4 hover:text-primary"
                            href={termsUrl}
                          >
                            {t("termsOfService")}
                          </a>
                        </>
                      )}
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
                      disabled={!termsUrl || !highAnnualPrice}
                    >
                      {t("plans.high.cta")}
                    </Button>

                    <TierRenewalTerms>
                      {highAnnualPrice
                        ? t("trialRenewalTermsAnnual", {
                            annualPrice: highAnnualPrice.recurring,
                          })
                        : t("planUnavailable")}
                      {termsUrl && (
                        <>
                          {" "}
                          <a
                            className="underline underline-offset-4 hover:text-primary"
                            href={termsUrl}
                          >
                            {t("termsOfService")}
                          </a>
                        </>
                      )}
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
      </main>
      <Footer />
    </>
  );
}
