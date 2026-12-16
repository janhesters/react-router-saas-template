import { IconAlertCircle, IconMail } from "@tabler/icons-react";
import { Trans, useTranslation } from "react-i18next";
import { data, Form, href, Link, useNavigation } from "react-router";
import * as z from "zod";

import type { Route } from "./+types/register";
import { GeneralErrorBoundary } from "~/components/general-error-boundary";
import { GooggleIcon } from "~/components/svgs/google-icon";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button, buttonVariants } from "~/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
  FieldSet,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "~/components/ui/input-group";
import { Spinner } from "~/components/ui/spinner";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { getInviteInfoForAuthRoutes } from "~/features/organizations/organizations-helpers.server";
import { getTodayIsoDate } from "~/features/user-authentication/registration/age-gate";
import { getAgeGateStatusFromSession } from "~/features/user-authentication/registration/age-gate-session.server";
import { registerAction } from "~/features/user-authentication/registration/register-action.server";
import { registerFormSchema } from "~/features/user-authentication/registration/registration-schemas";
import { RegistrationVerificationAwaiting } from "~/features/user-authentication/registration/registration-verification-awaiting";
import { registerIntents } from "~/features/user-authentication/user-authentication-constants";
import {
  getIsAgeGateBlocked,
  getIsAwaitingEmailConfirmation,
} from "~/features/user-authentication/user-authentication-helpers";
import { cn } from "~/lib/utils";
import { useForm } from "~/utils/conform";
import { getPageTitle } from "~/utils/get-page-title.server";

z.config({ jitless: true });

export const REGISTER_WITH_EMAIL_INTENT = registerIntents.registerWithEmail;
export const REGISTER_WITH_GOOGLE_INTENT = registerIntents.registerWithGoogle;

export async function loader({ context, request }: Route.LoaderArgs) {
  const i18n = getInstance(context);
  const [linkData, ageGateStatus] = await Promise.all([
    getInviteInfoForAuthRoutes(request),
    getAgeGateStatusFromSession(request),
  ]);

  return data(
    {
      inviteLinkInfo: linkData.inviteLinkInfo,
      isAgeGateBlocked: ageGateStatus === "blocked",
      maxDateOfBirth: getTodayIsoDate(),
      pageTitle: getPageTitle(
        i18n.t.bind(i18n),
        "userAuthentication:register.pageTitle",
      ),
    },
    { headers: linkData.headers },
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.pageTitle },
];

export async function action(args: Route.ActionArgs) {
  return registerAction(args);
}

export default function RegisterRoute({
  actionData,
  loaderData,
}: Route.ComponentProps) {
  const { t } = useTranslation("userAuthentication", {
    keyPrefix: "register",
  });
  const { inviteLinkInfo, maxDateOfBirth } = loaderData;

  const isAgeGateBlocked =
    loaderData.isAgeGateBlocked || getIsAgeGateBlocked(actionData);
  const isAwaitingEmailConfirmation =
    getIsAwaitingEmailConfirmation(actionData);

  const { fields, form } = useForm(registerFormSchema, {
    lastResult: actionData?.result,
  });

  const navigation = useNavigation();
  const isRegisteringWithEmail =
    navigation.formData?.get("intent") === REGISTER_WITH_EMAIL_INTENT;
  const isRegisteringWithGoogle =
    navigation.formData?.get("intent") === REGISTER_WITH_GOOGLE_INTENT;
  const isSubmitting = isRegisteringWithEmail || isRegisteringWithGoogle;

  if (isAgeGateBlocked) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">{t("ageGate.blockedTitle")}</h1>
        </div>

        <Alert>
          <IconAlertCircle />
          <AlertTitle>{t("ageGate.blockedAlertTitle")}</AlertTitle>
          <AlertDescription>{t("ageGate.blockedDescription")}</AlertDescription>
        </Alert>

        <Link
          className={buttonVariants({
            className: "w-full",
            variant: "outline",
          })}
          to={href("/")}
        >
          {t("ageGate.backToHome")}
        </Link>
      </div>
    );
  }

  if (isAwaitingEmailConfirmation) {
    return (
      <RegistrationVerificationAwaiting
        email={actionData?.email}
        isResending={isRegisteringWithEmail}
        isSubmitting={isSubmitting}
      />
    );
  }

  return (
    <FieldSet disabled={isSubmitting}>
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold">
            {inviteLinkInfo
              ? t("form.joinOrganization", {
                  organizationName: inviteLinkInfo.organizationName,
                })
              : t("title")}
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            {inviteLinkInfo
              ? t("form.joinOrganizationDescription", {
                  creatorName: inviteLinkInfo.creatorName,
                  organizationName: inviteLinkInfo.organizationName,
                })
              : t("subtitle")}
          </p>
        </div>

        <Form method="POST" {...form.props}>
          <FieldGroup>
            <Field data-invalid={fields.dateOfBirth.ariaInvalid}>
              <FieldLabel htmlFor={fields.dateOfBirth.id}>
                {t("dateOfBirthLabel")}
              </FieldLabel>
              <Input
                {...fields.dateOfBirth.inputProps}
                autoComplete="bday"
                max={maxDateOfBirth}
                type="date"
              />
              <FieldDescription>{t("dateOfBirthDescription")}</FieldDescription>
              <FieldError
                errors={fields.dateOfBirth.errors}
                id={fields.dateOfBirth.errorId}
              />
            </Field>

            <Field data-invalid={fields.email.ariaInvalid}>
              <FieldLabel htmlFor={fields.email.id}>
                {t("emailLabel")}
              </FieldLabel>
              <InputGroup>
                <InputGroupInput
                  {...fields.email.inputProps}
                  autoComplete="email"
                  placeholder={t("emailPlaceholder")}
                  type="email"
                />
                <InputGroupAddon>
                  <IconMail />
                </InputGroupAddon>
              </InputGroup>
              <FieldError
                errors={fields.email.errors}
                id={fields.email.errorId}
              />
            </Field>

            <Field>
              <Button
                name="intent"
                type="submit"
                value={REGISTER_WITH_EMAIL_INTENT}
              >
                {isRegisteringWithEmail ? (
                  <>
                    <Spinner /> {t("submitButtonSubmitting")}
                  </>
                ) : (
                  t("submitButton")
                )}
              </Button>
            </Field>

            <FieldSeparator>{t("separator")}</FieldSeparator>

            <Field>
              <Button
                name="intent"
                type="submit"
                value={REGISTER_WITH_GOOGLE_INTENT}
                variant="outline"
              >
                {isRegisteringWithGoogle ? (
                  <>
                    <Spinner /> {t("googleButton")}
                  </>
                ) : (
                  <>
                    <GooggleIcon /> {t("googleButton")}
                  </>
                )}
              </Button>
            </Field>
          </FieldGroup>
        </Form>

        <Field>
          <FieldDescription className="text-center">
            <Trans
              components={{
                pp: (
                  <Link
                    className={cn(
                      buttonVariants({ variant: "link" }),
                      "max-h-min p-0 text-muted-foreground underline underline-offset-4 hover:text-primary",
                    )}
                    to={href("/privacy-policy")}
                  />
                ),
                tos: (
                  <Link
                    className={cn(
                      buttonVariants({ variant: "link" }),
                      "max-h-min p-0 text-muted-foreground underline underline-offset-4 hover:text-primary",
                    )}
                    to={href("/terms-of-service")}
                  />
                ),
              }}
              i18nKey="register.legal"
              ns="userAuthentication"
            />
          </FieldDescription>
        </Field>

        <FieldSeparator />

        <Field>
          <FieldDescription className="text-center">
            <Trans
              components={{
                login: (
                  <Link
                    className={cn(
                      buttonVariants({ variant: "link" }),
                      "max-h-min p-0 text-muted-foreground hover:text-primary",
                    )}
                    to={href("/login")}
                  />
                ),
              }}
              i18nKey="register.loginCta"
              ns="userAuthentication"
            />
          </FieldDescription>
        </Field>
      </FieldGroup>
    </FieldSet>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
