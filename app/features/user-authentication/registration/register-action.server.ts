import { report } from "@conform-to/react/future";
import { data, redirect } from "react-router";
import { z } from "zod";

import { anonymousContext } from "../user-authentication-middleware.server";
import { evaluateDateOfBirth } from "./age-gate";
import {
  createAgeGateBlockedHeaders,
  createAgeGateVerifiedHeaders,
  getAgeGateStatusFromSession,
} from "./age-gate-session.server";
import {
  dateOfBirthSchema,
  registerWithEmailSchema,
  registerWithGoogleSchema,
} from "./registration-schemas";
import type { Route } from ".react-router/types/app/routes/_user-authentication+/_anonymous-routes+/+types/register";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import { retrieveUserAccountFromDatabaseByEmail } from "~/features/user-accounts/user-accounts-model.server";
import { getErrorMessage } from "~/utils/get-error-message";
import { badRequest } from "~/utils/http-responses.server";
import { validateFormData } from "~/utils/validate-form-data.server";

const registerSchema = z.discriminatedUnion("intent", [
  registerWithEmailSchema,
  registerWithGoogleSchema,
]);

const registerWithVerifiedSessionSchema = z.discriminatedUnion("intent", [
  registerWithEmailSchema.extend({
    dateOfBirth: dateOfBirthSchema.optional(),
  }),
  registerWithGoogleSchema.extend({
    dateOfBirth: dateOfBirthSchema.optional(),
  }),
]);

export async function registerAction({ context, request }: Route.ActionArgs) {
  const existingAgeGateStatus = await getAgeGateStatusFromSession(request);

  if (existingAgeGateStatus === "blocked") {
    return data(
      { isAgeGateBlocked: true as const, result: undefined },
      { status: 403 },
    );
  }

  const { supabase } = context.get(anonymousContext);
  const i18n = getInstance(context);
  const schema =
    existingAgeGateStatus === "verified"
      ? registerWithVerifiedSessionSchema
      : registerSchema;
  const result = await validateFormData(request, schema);

  if (!result.success) {
    return result.response;
  }

  const body = result.data;

  // COPPA neutral age gate: evaluate before any PII lookup or provider call
  // and persist only an HttpOnly blocked state so underage visitors cannot
  // immediately retry with a different date of birth.
  if (
    body.dateOfBirth &&
    evaluateDateOfBirth(body.dateOfBirth).status === "underage"
  ) {
    return data(
      { isAgeGateBlocked: true as const, result: undefined },
      { headers: await createAgeGateBlockedHeaders(), status: 403 },
    );
  }

  switch (body.intent) {
    case "registerWithEmail": {
      const userAccount = await retrieveUserAccountFromDatabaseByEmail(
        body.email,
      );

      if (userAccount) {
        return badRequest({
          result: report(result.submission, {
            error: {
              fieldErrors: {
                email: ["userAuthentication:register.form.userAlreadyExists"],
              },
              formErrors: [],
            },
          }),
        });
      }

      const { data: otpData, error } = await supabase.auth.signInWithOtp({
        email: body.email,
        options: {
          data: { appName: i18n.t("translation:appName"), intent: body.intent },
          emailRedirectTo: new URL(
            "/register/confirm",
            process.env.APP_URL,
          ).toString(),
          shouldCreateUser: true,
        },
      });

      if (error) {
        const errorMessage = getErrorMessage(error);

        if (errorMessage.includes("you can only request this after")) {
          return badRequest({
            result: report(result.submission, {
              error: {
                fieldErrors: {
                  email: [
                    "userAuthentication:register.form.registrationFailed",
                  ],
                },
                formErrors: [],
              },
            }),
          });
        }

        throw error;
      }

      return data(
        { ...otpData, email: body.email, result: undefined },
        { headers: await createAgeGateVerifiedHeaders() },
      );
    }
    case "registerWithGoogle": {
      const { data: oauthData, error } = await supabase.auth.signInWithOAuth({
        options: {
          redirectTo: new URL("/auth/callback", process.env.APP_URL).toString(),
        },
        provider: "google",
      });

      if (error) {
        throw error;
      }

      return redirect(oauthData.url, {
        headers: await createAgeGateVerifiedHeaders(),
      });
    }
  }
}
