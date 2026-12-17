import { RouterContextProvider } from "react-router";
import { describe, expect, onTestFinished, test, vi } from "vitest";

import { action } from "./register";
import { i18nextMiddleware } from "~/features/localization/i18next-middleware.server";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import {
  deleteUserAccountFromDatabaseById,
  saveUserAccountToDatabase,
} from "~/features/user-accounts/user-accounts-model.server";
import {
  createAgeGateBlockedHeaders,
  createAgeGateVerifiedHeaders,
} from "~/features/user-authentication/registration/age-gate-session.server";
import {
  AGE_GATE_SESSION_NAME,
  AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
} from "~/features/user-authentication/registration/registration-constants";
import { registerIntents } from "~/features/user-authentication/user-authentication-constants";
import { anonymousMiddleware } from "~/features/user-authentication/user-authentication-middleware.server";
import {
  createRateLimitedEmail,
  supabaseHandlers,
} from "~/test/mocks/handlers/supabase";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import {
  createAuthenticatedRequest,
  createTestContextProvider,
} from "~/test/test-utils";
import { toFormData } from "~/utils/to-form-data";

const createUrl = () => `http://localhost:3000/register`;

const pattern = "/register";
const adultDateOfBirth = "1995-06-15";

const getUnderageDateOfBirth = () => {
  const now = new Date();
  return `${now.getUTCFullYear() - 10}-06-15`;
};

async function sendRequest({
  cookie,
  formData,
}: {
  cookie?: string;
  formData: FormData;
}) {
  const headers = cookie ? new Headers({ Cookie: cookie }) : undefined;
  const request = new Request(createUrl(), {
    body: formData,
    headers,
    method: "POST",
  });
  const params = {};

  return await action({
    context: await createTestContextProvider({
      middlewares: [anonymousMiddleware],
      params,
      pattern,
      request,
    }),
    params,
    pattern,
    request,
    url: new URL(request.url),
  });
}

setupMockServerLifecycle(...supabaseHandlers);

describe("/register route action", () => {
  test("given: an authenticated request, should: throw a redirect to the organizations page", async () => {
    expect.assertions(2);

    const userAccount = createPopulatedUserAccount();
    await saveUserAccountToDatabase(userAccount);
    onTestFinished(async () => {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    });
    const request = await createAuthenticatedRequest({
      formData: toFormData({}),
      method: "POST",
      url: createUrl(),
      user: userAccount,
    });
    const params = {};

    try {
      await action({
        context: await createTestContextProvider({
          middlewares: [anonymousMiddleware],
          params,
          pattern,
          request,
        }),
        params,
        pattern,
        request,
        url: new URL(request.url),
      });
    } catch (error) {
      if (error instanceof Response) {
        expect(error.status).toEqual(302);
        expect(error.headers.get("Location")).toEqual("/organizations");
      }
    }
  });

  test("given: an invalid intent, should: return a 400 status code with an error message", async () => {
    const formData = toFormData({ intent: "invalid-intent" });

    const actual = await sendRequest({ formData });

    expect(actual).toMatchObject({
      data: {
        result: {
          error: {
            fieldErrors: {
              intent: expect.arrayContaining([
                "Invalid discriminator value. Expected 'registerWithEmail' | 'registerWithGoogle'",
              ]),
            },
          },
        },
      },
      init: { status: 400 },
    });
  });

  test("given: no intent, should: return a 400 status code with an error message", async () => {
    const formData = toFormData({});

    const actual = await sendRequest({ formData });

    expect(actual).toMatchObject({
      data: {
        result: {
          error: {
            fieldErrors: {
              intent: expect.arrayContaining([
                "Invalid discriminator value. Expected 'registerWithEmail' | 'registerWithGoogle'",
              ]),
            },
          },
        },
      },
      init: { status: 400 },
    });
  });

  test("given: an existing blocked age-gate cookie and an adult date of birth, should: return 403 without allowing retry", async () => {
    const blockedHeaders = await createAgeGateBlockedHeaders();
    const cookie = blockedHeaders.get("Set-Cookie") ?? undefined;
    const formData = toFormData({
      dateOfBirth: adultDateOfBirth,
      email: "new-user@example.com",
      intent: registerIntents.registerWithEmail,
    });

    const actual = await sendRequest({ cookie, formData });

    expect(actual).toMatchObject({
      data: { isAgeGateBlocked: true, result: undefined },
      init: { status: 403 },
    });
  });

  describe(`${registerIntents.registerWithEmail} intent`, () => {
    const intent = registerIntents.registerWithEmail;

    test("given: a valid email and eligible date of birth for a new user, should: return the user's email with no session or user and set a verified age-gate cookie", async () => {
      const email = "new-user@example.com";
      const formData = toFormData({
        dateOfBirth: adultDateOfBirth,
        email,
        intent,
      });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: { email, result: undefined, session: null, user: null },
      });
      const headers =
        actual && typeof actual === "object" && "init" in actual
          ? new Headers(actual.init?.headers)
          : new Headers();
      expect(headers.get("Set-Cookie")).toContain(`${AGE_GATE_SESSION_NAME}=`);
    });

    test("given: a resend from the waiting form with a verified age-gate cookie and no date of birth, should: send another link and return the user's email with no session or user", async () => {
      const email = "resend-user@example.com";
      const verifiedHeaders = await createAgeGateVerifiedHeaders();
      const cookie = verifiedHeaders.get("Set-Cookie") ?? undefined;
      const formData = toFormData({ email, intent });

      const actual = await sendRequest({ cookie, formData });

      expect(actual).toMatchObject({
        data: { email, result: undefined, session: null, user: null },
      });
    });

    test("given: a resend with a verified age-gate cookie whose lifetime ended and no date of birth, should: return a 400 asking for the date of birth", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const issuedAt = new Date("2026-12-17T12:00:00.000Z");
      vi.setSystemTime(issuedAt);
      const verifiedHeaders = await createAgeGateVerifiedHeaders();
      const cookie = verifiedHeaders.get("Set-Cookie") ?? undefined;
      vi.setSystemTime(
        issuedAt.getTime() + AGE_GATE_VERIFIED_MAX_AGE_SECONDS * 1000,
      );
      const formData = toFormData({ email: "resend-user@example.com", intent });

      const actual = await sendRequest({ cookie, formData });

      expect(actual).toMatchObject({
        data: {
          result: {
            error: {
              fieldErrors: {
                dateOfBirth: expect.arrayContaining([
                  "userAuthentication:register.errors.dateOfBirthRequired",
                ]),
              },
            },
          },
        },
        init: { status: 400 },
      });
    });

    test("given: an underage date of birth for email registration, should: return 403 and set an HttpOnly blocked age-gate cookie", async () => {
      const formData = toFormData({
        dateOfBirth: getUnderageDateOfBirth(),
        email: "child@example.com",
        intent,
      });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: { isAgeGateBlocked: true, result: undefined },
        init: { status: 403 },
      });
      const headers =
        actual && typeof actual === "object" && "init" in actual
          ? new Headers(actual.init?.headers)
          : new Headers();
      expect(headers.get("Set-Cookie")).toContain(`${AGE_GATE_SESSION_NAME}=`);
      expect(headers.get("Set-Cookie")).toContain("HttpOnly");
    });

    test.each([
      {
        body: { dateOfBirth: adultDateOfBirth, intent },
        given: "no email",
      },
      {
        body: { dateOfBirth: adultDateOfBirth, email: "invalid-email", intent },
        given: "an invalid email",
      },
    ])(
      "given: $given, should: return a 400 status code with an error message",
      async ({ body }) => {
        const formData = toFormData(body);

        const actual = await sendRequest({ formData });
        expect(actual).toMatchObject({
          data: {
            result: {
              error: {
                fieldErrors: {
                  email: expect.arrayContaining([
                    "userAuthentication:register.errors.invalidEmail",
                  ]),
                },
              },
            },
          },
          init: { status: 400 },
        });
      },
    );

    test.each([
      {
        body: { email: "new-user@example.com", intent },
        expectedError: "userAuthentication:register.errors.dateOfBirthRequired",
        given: "no date of birth",
      },
      {
        body: {
          dateOfBirth: "2999-01-01",
          email: "new-user@example.com",
          intent,
        },
        expectedError: "userAuthentication:register.errors.invalidDateOfBirth",
        given: "a future date of birth",
      },
    ])(
      "given: $given, should: return a 400 status code with a dateOfBirth field error",
      async ({ body, expectedError }) => {
        const formData = toFormData(body);

        const actual = await sendRequest({ formData });

        expect(actual).toMatchObject({
          data: {
            result: {
              error: {
                fieldErrors: {
                  dateOfBirth: expect.arrayContaining([expectedError]),
                },
              },
            },
          },
          init: { status: 400 },
        });
      },
    );

    test("given: a valid email for an existing user, should: return a 400 status code with an error message", async () => {
      const userAccount = createPopulatedUserAccount();
      await saveUserAccountToDatabase(userAccount);
      onTestFinished(async () => {
        await deleteUserAccountFromDatabaseById(userAccount.id);
      });
      const formData = toFormData({
        dateOfBirth: adultDateOfBirth,
        email: userAccount.email,
        intent,
      });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: {
          result: {
            error: {
              fieldErrors: {
                email: expect.arrayContaining([
                  "userAuthentication:register.form.userAlreadyExists",
                ]),
              },
            },
          },
        },
        init: { status: 400 },
      });
    });

    test("given: too many requests in a short time, should: return a 400 status code with an error message", async () => {
      const email = createRateLimitedEmail();
      const formData = toFormData({
        dateOfBirth: adultDateOfBirth,
        email,
        intent,
      });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: {
          result: {
            error: {
              fieldErrors: {
                email: expect.arrayContaining([
                  "userAuthentication:register.form.registrationFailed",
                ]),
              },
            },
          },
        },
        init: { status: 400 },
      });
    });
  });

  describe(`${registerIntents.registerWithGoogle} intent`, () => {
    const intent = registerIntents.registerWithGoogle;

    test("given: a Google registration request without a date of birth, should: return a 400 error without redirecting", async () => {
      const formData = toFormData({ intent });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: {
          result: {
            error: {
              fieldErrors: {
                dateOfBirth: expect.arrayContaining([
                  "userAuthentication:register.errors.dateOfBirthRequired",
                ]),
              },
            },
          },
        },
        init: { status: 400 },
      });
    });

    test("given: a Google registration request with an underage date of birth, should: return 403 and set a blocked age-gate cookie", async () => {
      const formData = toFormData({
        dateOfBirth: getUnderageDateOfBirth(),
        intent,
      });

      const actual = await sendRequest({ formData });

      expect(actual).toMatchObject({
        data: { isAgeGateBlocked: true, result: undefined },
        init: { status: 403 },
      });
      const headers =
        actual && typeof actual === "object" && "init" in actual
          ? new Headers(actual.init?.headers)
          : new Headers();
      expect(headers.get("Set-Cookie")).toContain(`${AGE_GATE_SESSION_NAME}=`);
    });

    test("given: a registration request with Google and an eligible date of birth, should: return a redirect response to Supabase OAuth URL with code_verifier and age-gate cookies", async () => {
      const formData = toFormData({ dateOfBirth: adultDateOfBirth, intent });
      const request = new Request(createUrl(), {
        body: formData,
        method: "POST",
      });
      const params = {};

      const context = new RouterContextProvider();
      await i18nextMiddleware(
        { context, params, pattern, request, url: new URL(request.url) },
        () => Promise.resolve(new Response(null, { status: 200 })),
      );
      const response = (await anonymousMiddleware(
        { context, params, pattern, request, url: new URL(request.url) },
        () =>
          action({
            context,
            params,
            pattern,
            request,
            url: new URL(request.url),
          }) as Promise<Response>,
      )) as Response;

      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toMatch(
        /^https:\/\/.*\.supabase\.co\/auth\/v1\/authorize\?provider=google/,
      );
      expect(response.headers.get("Set-Cookie")).toMatch(
        /sb-.*-auth-token-code-verifier=/,
      );
      expect(response.headers.get("Set-Cookie")).toContain(
        `${AGE_GATE_SESSION_NAME}=`,
      );
    });
  });
});
