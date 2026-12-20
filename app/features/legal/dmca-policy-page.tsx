import { IconAlertTriangle } from "@tabler/icons-react";
import { Trans, useTranslation } from "react-i18next";

import type { DmcaAgentInfo } from "./dmca-agent.server";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Separator } from "~/components/ui/separator";

export type DmcaPolicyPageProps = {
  dmcaAgent: DmcaAgentInfo;
};

export function DmcaPolicyPage({ dmcaAgent }: DmcaPolicyPageProps) {
  const { t } = useTranslation("legal", { keyPrefix: "dmca" });
  const takedownItems = t("takedownNotice.items", {
    returnObjects: true,
  }) as string[];

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-6 py-24 sm:py-32">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("heading")}
        </h1>

        <p className="text-base text-muted-foreground">{t("description")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("agentCard.title")}</CardTitle>
          <CardDescription>{t("agentCard.description")}</CardDescription>
        </CardHeader>

        <CardContent>
          {dmcaAgent.isConfigured ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-[12rem_1fr]">
              <dt className="font-medium text-muted-foreground">
                {t("agentCard.nameLabel")}
              </dt>
              <dd>{dmcaAgent.name}</dd>

              {dmcaAgent.organization && (
                <>
                  <dt className="font-medium text-muted-foreground">
                    {t("agentCard.organizationLabel")}
                  </dt>
                  <dd>{dmcaAgent.organization}</dd>
                </>
              )}

              <dt className="font-medium text-muted-foreground">
                {t("agentCard.addressLabel")}
              </dt>
              <dd>{dmcaAgent.address}</dd>

              <dt className="font-medium text-muted-foreground">
                {t("agentCard.emailLabel")}
              </dt>
              <dd>
                <a
                  className="underline underline-offset-4 hover:text-primary"
                  href={`mailto:${dmcaAgent.email}`}
                >
                  {dmcaAgent.email}
                </a>
              </dd>

              <dt className="font-medium text-muted-foreground">
                {t("agentCard.phoneLabel")}
              </dt>
              <dd>
                <a
                  className="underline underline-offset-4 hover:text-primary"
                  href={`tel:${dmcaAgent.phone}`}
                >
                  {dmcaAgent.phone}
                </a>
              </dd>
            </dl>
          ) : (
            <Alert>
              <IconAlertTriangle />
              <AlertTitle>{t("agentCard.unconfiguredAlertTitle")}</AlertTitle>
              <AlertDescription>
                <Trans
                  components={{
                    directory: (
                      <a
                        className="underline underline-offset-4 hover:text-primary"
                        href="https://dmca.copyright.gov"
                        rel="noreferrer"
                        target="_blank"
                      >
                        dmca.copyright.gov
                      </a>
                    ),
                  }}
                  i18nKey="dmca.agentCard.unconfiguredAlertDescription"
                  ns="legal"
                />
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Separator />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("takedownNotice.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("takedownNotice.description")}
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          {takedownItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </section>

      <Separator />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("counterNotice.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("counterNotice.description")}
        </p>
      </section>

      <Separator />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("repeatInfringers.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("repeatInfringers.description")}
        </p>
      </section>
    </div>
  );
}
