/* oxlint-disable typescript/no-non-null-assertion -- test code */

import { data, href } from "react-router";
import { describe, expect, onTestFinished, test, vi } from "vitest";

import { action } from "./_sidebar-layout";
import {
  OPEN_CHECKOUT_SESSION_INTENT,
  priceLookupKeysByTierAndInterval,
} from "~/features/billing/billing-constants";
import { getRandomLookupKey } from "~/features/billing/billing-factories.server";
import {
  MARK_ALL_NOTIFICATIONS_AS_READ_INTENT,
  MARK_ONE_NOTIFICATION_AS_READ_INTENT,
  NOTIFICATION_PANEL_OPENED_INTENT,
} from "~/features/notifications/notification-constants";
import {
  createPopulatedNotification,
  createPopulatedNotificationRecipient,
} from "~/features/notifications/notifications-factories.server";
import {
  retrieveNotificationPanelForUserAndOrganizationFromDatabaseById,
  retrieveNotificationRecipientsForUserAndOrganizationFromDatabase,
  saveNotificationWithRecipientForUserAndOrganizationInDatabaseById,
} from "~/features/notifications/notifications-model.server";
import { SWITCH_ORGANIZATION_INTENT } from "~/features/organizations/layout/sidebar-layout-constants";
import { createPopulatedOrganization } from "~/features/organizations/organizations-factories.server";
import {
  addMembersToOrganizationInDatabaseById,
  saveOrganizationToDatabase,
} from "~/features/organizations/organizations-model.server";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import {
  deleteUserAccountFromDatabaseById,
  saveUserAccountToDatabase,
} from "~/features/user-accounts/user-accounts-model.server";
import type { Organization, UserAccount } from "~/generated/client";
import { OrganizationMembershipRole } from "~/generated/client";
import { stripeHandlers } from "~/test/mocks/handlers/stripe";
import { supabaseHandlers } from "~/test/mocks/handlers/supabase";
import { setupMockServerLifecycle } from "~/test/msw-test-utils";
import {
  setupUserWithOrgAndAddAsMember,
  setupUserWithTrialOrgAndAddAsMember,
} from "~/test/server-test-utils";
import {
  createAuthenticatedRequest,
  createOrganizationMembershipTestContextProvider,
} from "~/test/test-utils";
import type { DataWithResponseInit } from "~/utils/http-responses.server";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "~/utils/http-responses.server";
import { toFormData } from "~/utils/to-form-data";

const createUrl = (organizationSlug: string) =>
  `http://localhost:3000/organizations/${organizationSlug}`;

const pattern = "/organizations/:organizationSlug";

async function sendAuthenticatedRequest({
  formData,
  organizationSlug,
  user,
}: {
  formData: FormData;
  organizationSlug: Organization["slug"];
  user: UserAccount;
}) {
  const request = await createAuthenticatedRequest({
    formData,
    method: "POST",
    url: createUrl(organizationSlug),
    user,
  });
  const params = { organizationSlug };

  return await action({
    context: await createOrganizationMembershipTestContextProvider({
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

const server = setupMockServerLifecycle(...supabaseHandlers, ...stripeHandlers);

/**
 * Seed `count` notifications (each with one recipient) into the test database
 * for the given user and organization.
 */
async function setupNotificationsForUserAndOrganization({
  count = 1,
  organization,
  user,
}: {
  count?: number;
  organization: Organization;
  user: UserAccount;
}) {
  const notifications = Array.from({ length: count }).map(() =>
    createPopulatedNotification({ organizationId: organization.id }),
  );
  const notificationsWithRecipients = await Promise.all(
    notifications.map((notification) => {
      const { notificationId: _, ...recipient } =
        createPopulatedNotificationRecipient({
          notificationId: notification.id,
          readAt: null,
          userId: user.id,
        });

      return saveNotificationWithRecipientForUserAndOrganizationInDatabaseById({
        notification,
        recipient,
      });
    }),
  );

  return {
    notifications,
    recipients: notificationsWithRecipients.map(
      ({ recipients }) => recipients[0],
    ),
  };
}

describe("/organizations/:organizationSlug route action", () => {
  test("given: an unauthenticated request, should: throw a redirect to the login page", async () => {
    expect.assertions(2);

    const organization = createPopulatedOrganization();
    const request = new Request(createUrl(organization.slug), {
      body: toFormData({}),
      method: "POST",
    });
    const params = { organizationSlug: organization.slug };

    try {
      await action({
        context: await createOrganizationMembershipTestContextProvider({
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
        expect(error.headers.get("Location")).toEqual(
          `/login?redirectTo=%2Forganizations%2F${organization.slug}`,
        );
      }
    }
  });

  test("given: a user who is not a member of the organization, should: throw a 404", async () => {
    expect.assertions(1);
    // Create a user with an organization.
    const { user } = await setupUserWithOrgAndAddAsMember();
    // Creates a user and another organization.
    const { organization } = await setupUserWithOrgAndAddAsMember();

    try {
      await sendAuthenticatedRequest({
        formData: toFormData({}),
        organizationSlug: organization.slug,
        user,
      });
    } catch (error) {
      const expected = notFound();

      expect(error).toEqual(expected);
    }
  });

  describe(`${SWITCH_ORGANIZATION_INTENT} intent`, () => {
    const intent = SWITCH_ORGANIZATION_INTENT;

    const createBody = ({
      currentPath = href("/organizations/:organizationSlug/settings/general", {
        organizationSlug: createPopulatedOrganization().slug,
      }),
      organizationId = createPopulatedOrganization().id,
    }: Partial<{
      currentPath: string;
      organizationId: string;
    }>) => toFormData({ currentPath, intent, organizationId });

    test("given: a valid organization switch request, should: redirect to the new organization's same route with updated cookie", async () => {
      const { organization: currentOrg, user } =
        await setupUserWithOrgAndAddAsMember();
      const targetOrg = createPopulatedOrganization();
      await saveOrganizationToDatabase(targetOrg);
      await addMembersToOrganizationInDatabaseById({
        id: targetOrg.id,
        members: [user.id],
        role: "member",
      });

      const formData = createBody({
        currentPath: href("/organizations/:organizationSlug/settings/general", {
          organizationSlug: currentOrg.slug,
        }),
        organizationId: targetOrg.id,
      });

      const response = (await sendAuthenticatedRequest({
        formData,
        organizationSlug: currentOrg.slug,
        user,
      })) as Response;

      expect(response.status).toEqual(302);
      expect(response.headers.get("Location")).toEqual(
        `/organizations/${targetOrg.slug}/settings/general`,
      );

      // Verify cookie is set correctly
      const cookie = response.headers.get("Set-Cookie");
      expect(cookie).toContain(`__organization_switcher=ey`);
    });

    test("given: an invalid organization ID of a non-existent organization, should: return a 404 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const formData = createBody({
        currentPath: href("/organizations/:organizationSlug/settings/general", {
          organizationSlug: organization.slug,
        }),
        organizationId: "invalid-id",
      });

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: organization.slug,
        user,
      });
      const expected = notFound();

      expect(actual).toEqual(expected);
    });

    test("given: a request to switch to an organization the user is not a member of, should: return a 404", async () => {
      const { organization: currentOrg, user } =
        await setupUserWithOrgAndAddAsMember();
      const { organization: targetOrg } =
        await setupUserWithOrgAndAddAsMember();

      const formData = createBody({
        currentPath: href("/organizations/:organizationSlug/settings/general", {
          organizationSlug: currentOrg.slug,
        }),
        organizationId: targetOrg.id,
      });

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: currentOrg.slug,
        user,
      });
      const expected = notFound();

      expect(actual).toEqual(expected);
    });

    test("given: a request without an intent, should: return a 400 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const formData = createBody({
        currentPath: href("/organizations/:organizationSlug/settings/general", {
          organizationSlug: organization.slug,
        }),
        organizationId: organization.id,
      });
      formData.delete("intent");

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: organization.slug,
        user,
      });
      const expected = badRequest({
        result: {
          error: {
            fieldErrors: {
              intent: expect.arrayContaining([
                "Invalid discriminator value. Expected 'markAllAsRead' | 'markOneAsRead' | 'notificationPanelOpened' | 'switchOrganization' | 'openCheckoutSession'",
              ]),
            },
          },
        },
      });

      expect(actual).toMatchObject(expected);
    });

    test("given: a request with an invalid intent, should: return a 400 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const formData = createBody({
        currentPath: href("/organizations/:organizationSlug/settings/general", {
          organizationSlug: organization.slug,
        }),
        organizationId: organization.id,
      });
      formData.delete("intent");
      formData.append("intent", "invalidIntent");

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: organization.slug,
        user,
      });
      const expected = badRequest({
        result: {
          error: {
            fieldErrors: {
              intent: expect.arrayContaining([
                "Invalid discriminator value. Expected 'markAllAsRead' | 'markOneAsRead' | 'notificationPanelOpened' | 'switchOrganization' | 'openCheckoutSession'",
              ]),
            },
          },
        },
      });

      expect(actual).toMatchObject(expected);
    });

    test("given: no organization ID, should: return a 400 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const formData = createBody({});
      formData.delete("organizationId");

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: organization.slug,
        user,
      });
      const expected = badRequest({
        result: {
          error: {
            fieldErrors: {
              organizationId: expect.arrayContaining([
                expect.stringContaining("expected string, received undefined"),
              ]),
            },
          },
        },
      });

      expect(actual).toMatchObject(expected);
    });

    test("given: no current path, should: return a 400 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const formData = createBody({ organizationId: organization.id });
      formData.delete("currentPath");

      const actual = await sendAuthenticatedRequest({
        formData,
        organizationSlug: organization.slug,
        user,
      });
      const expected = badRequest({
        result: {
          error: {
            fieldErrors: {
              currentPath: expect.arrayContaining([
                expect.stringContaining("expected string, received undefined"),
              ]),
            },
          },
        },
      });

      expect(actual).toMatchObject(expected);
    });
  });

  describe(`${MARK_ALL_NOTIFICATIONS_AS_READ_INTENT} intent`, () => {
    const intent = MARK_ALL_NOTIFICATIONS_AS_READ_INTENT;

    test("given: a valid request, should: mark all notifications as read", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();
      await setupNotificationsForUserAndOrganization({
        count: 3,
        organization,
        user,
      });

      const actual = (await sendAuthenticatedRequest({
        formData: toFormData({ intent }),
        organizationSlug: organization.slug,
        user,
      })) as DataWithResponseInit<object>;
      const expected = data({});

      expect(actual.init?.status).toEqual(expected.init?.status);

      const updatedRecipients =
        await retrieveNotificationRecipientsForUserAndOrganizationFromDatabase({
          organizationId: organization.id,
          userId: user.id,
        });

      expect(updatedRecipients.length).toEqual(3);
      expect(
        updatedRecipients.every((recipient) => recipient.readAt !== null),
      ).toEqual(true);
    });
  });

  describe(`${MARK_ONE_NOTIFICATION_AS_READ_INTENT} intent`, () => {
    const intent = MARK_ONE_NOTIFICATION_AS_READ_INTENT;

    test("given: a valid request, should: mark the specified notification as read", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();
      const { recipients } = await setupNotificationsForUserAndOrganization({
        count: 2,
        organization,
        user,
      });
      const [recipient] = recipients;

      const actual = (await sendAuthenticatedRequest({
        formData: toFormData({ intent, recipientId: recipient!.id }),
        organizationSlug: organization.slug,
        user,
      })) as DataWithResponseInit<object>;
      const expected = data({});

      expect(actual.init?.status).toEqual(expected.init?.status);

      const updatedRecipients =
        await retrieveNotificationRecipientsForUserAndOrganizationFromDatabase({
          organizationId: organization.id,
          userId: user.id,
        });

      expect(updatedRecipients.length).toEqual(2);
      expect(
        updatedRecipients.find((r) => r.id === recipient!.id)?.readAt,
      ).not.toBeNull();
    });

    test("given: no recipientId, should: return a 400 with validation errors", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();
      await setupNotificationsForUserAndOrganization({
        count: 1,
        organization,
        user,
      });

      const actual = await sendAuthenticatedRequest({
        formData: toFormData({ intent }),
        organizationSlug: organization.slug,
        user,
      });
      const expected = badRequest({
        result: {
          error: {
            fieldErrors: {
              recipientId: expect.arrayContaining([
                expect.stringContaining("expected string, received undefined"),
              ]),
            },
          },
        },
      });

      expect(actual).toMatchObject(expected);
    });

    test("given: a recipient belonging to another user, should: return a 404", async () => {
      const { organization, user: userA } =
        await setupUserWithOrgAndAddAsMember();
      // seed one for A
      await setupNotificationsForUserAndOrganization({
        count: 1,
        organization,
        user: userA,
      });

      // create B in same org
      const { user: userB } = await setupUserWithOrgAndAddAsMember();
      await addMembersToOrganizationInDatabaseById({
        id: organization.id,
        members: [userB.id],
      });
      // seed one for B
      const { recipients: recipientsB } =
        await setupNotificationsForUserAndOrganization({
          count: 1,
          organization,
          user: userB,
        });
      const [recipientB] = recipientsB;

      const actual = (await sendAuthenticatedRequest({
        formData: toFormData({ intent, recipientId: recipientB!.id }),
        organizationSlug: organization.slug,
        user: userA,
      })) as DataWithResponseInit<{ message: string }>;
      const expected = notFound();

      expect(actual.init?.status).toEqual(expected.init?.status);
    });
  });

  describe(`${NOTIFICATION_PANEL_OPENED_INTENT} intent`, () => {
    const intent = NOTIFICATION_PANEL_OPENED_INTENT;

    test("given: a valid request, should: return a 200 and mark the notification panel as opened", async () => {
      const { organization, user } = await setupUserWithOrgAndAddAsMember();

      const panelBefore =
        await retrieveNotificationPanelForUserAndOrganizationFromDatabaseById({
          organizationId: organization.id,
          userId: user.id,
        });

      const actual = (await sendAuthenticatedRequest({
        formData: toFormData({ intent }),
        organizationSlug: organization.slug,
        user,
      })) as DataWithResponseInit<object>;
      const expected = data({});

      expect(actual.init?.status).toEqual(expected.init?.status);

      const panelAfter =
        await retrieveNotificationPanelForUserAndOrganizationFromDatabaseById({
          organizationId: organization.id,
          userId: user.id,
        });
      expect(panelAfter?.lastOpenedAt).not.toEqual(panelBefore?.lastOpenedAt);
    });
  });

  describe(`${OPEN_CHECKOUT_SESSION_INTENT} intent`, () => {
    const intent = OPEN_CHECKOUT_SESSION_INTENT;

    test.each([
      undefined,
      "",
      "not-a-url",
      "http://example.com/terms",
      "https://user:password@example.com/terms",
    ])(
      "given: unavailable terms configuration %s, should: refuse checkout despite consent",
      async (termsUrl) => {
        const { organization, user } =
          await setupUserWithTrialOrgAndAddAsMember({
            role: OrganizationMembershipRole.owner,
          });
        vi.stubEnv("BILLING_TERMS_URL", termsUrl);
        onTestFinished(() => {
          vi.unstubAllEnvs();
        });
        let stripeCalled = false;
        const listener = ({ request }: { request: Request }) => {
          if (
            ["/v1/checkout/sessions", "/v1/customers"].includes(
              new URL(request.url).pathname,
            )
          ) {
            stripeCalled = true;
          }
        };
        server.events.on("response:mocked", listener);
        onTestFinished(() =>
          server.events.removeListener("response:mocked", listener),
        );

        const actual = await sendAuthenticatedRequest({
          formData: toFormData({
            autoRenewalConsent: "on",
            intent,
            lookupKey: priceLookupKeysByTierAndInterval.mid.monthly,
          }),
          organizationSlug: organization.slug,
          user,
        });

        expect(actual).toMatchObject({ init: { status: 503 } });
        expect(stripeCalled).toEqual(false);
      },
    );

    test("given: a request missing autoRenewalConsent, should: return 400 without opening checkout", async () => {
      const { organization, user } = await setupUserWithTrialOrgAndAddAsMember({
        role: OrganizationMembershipRole.owner,
      });

      const actual = await sendAuthenticatedRequest({
        formData: toFormData({ intent, lookupKey: getRandomLookupKey() }),
        organizationSlug: organization.slug,
        user,
      });

      expect(actual).toMatchObject({
        data: {
          result: {
            error: {
              fieldErrors: {
                autoRenewalConsent: expect.arrayContaining([
                  "billing:noCurrentPlanModal.autoRenewalConsentRequired",
                ]),
              },
            },
          },
        },
        init: { status: 400 },
      });
    });

    test("given: a valid request from a member, should: return a 403", async () => {
      const { organization, user } = await setupUserWithTrialOrgAndAddAsMember({
        role: OrganizationMembershipRole.member,
      });

      const actual = (await sendAuthenticatedRequest({
        formData: toFormData({
          autoRenewalConsent: "on",
          intent,
          lookupKey: getRandomLookupKey(),
        }),
        organizationSlug: organization.slug,
        user,
      })) as DataWithResponseInit<object>;
      const expected = forbidden();

      expect(actual.init?.status).toEqual(expected.init?.status);
    });

    test.each([
      OrganizationMembershipRole.admin,
      OrganizationMembershipRole.owner,
    ])(
      "given: a valid request from a %s, but their organization already has a subscription, should: return a 409",
      async (role) => {
        const { organization, user } = await setupUserWithOrgAndAddAsMember({
          role,
        });

        const actual = (await sendAuthenticatedRequest({
          formData: toFormData({
            autoRenewalConsent: "on",
            intent,
            lookupKey: getRandomLookupKey(),
          }),
          organizationSlug: organization.slug,
          user,
        })) as DataWithResponseInit<object>;
        const expected = conflict();

        expect(actual).toEqual(expected);
      },
    );

    test.each([
      OrganizationMembershipRole.admin,
      OrganizationMembershipRole.owner,
    ])(
      "given: a valid request from a %s, but their organization has too many members for the chosen plan, should: return a 409",
      async (role) => {
        const { organization, user } =
          await setupUserWithTrialOrgAndAddAsMember({
            role,
          });
        const otherUser = createPopulatedUserAccount();
        await saveUserAccountToDatabase(otherUser);
        await addMembersToOrganizationInDatabaseById({
          id: organization.id,
          members: [otherUser.id],
        });
        onTestFinished(async () => {
          await deleteUserAccountFromDatabaseById(otherUser.id);
        });

        const actual = (await sendAuthenticatedRequest({
          formData: toFormData({
            autoRenewalConsent: "on",
            intent,
            lookupKey: priceLookupKeysByTierAndInterval.low.monthly,
          }),
          organizationSlug: organization.slug,
          user,
        })) as DataWithResponseInit<object>;
        const expected = conflict();

        expect(actual).toEqual(expected);
      },
    );

    test.each([
      OrganizationMembershipRole.admin,
      OrganizationMembershipRole.owner,
    ])(
      "given: a valid request from a %s, should: return a 302 and redirect to the customer portal",
      async (role) => {
        let checkoutSessionCalled = false;
        const checkoutListener = ({ request }: { request: Request }) => {
          if (new URL(request.url).pathname === "/v1/checkout/sessions") {
            checkoutSessionCalled = true;
          }
        };
        server.events.on("response:mocked", checkoutListener);
        onTestFinished(() => {
          server.events.removeListener("response:mocked", checkoutListener);
        });

        const { organization, user } =
          await setupUserWithTrialOrgAndAddAsMember({
            role,
          });

        const response = (await sendAuthenticatedRequest({
          formData: toFormData({
            autoRenewalConsent: "on",
            intent,
            lookupKey: getRandomLookupKey(),
          }),
          organizationSlug: organization.slug,
          user,
        })) as Response;

        expect(response.status).toEqual(302);
        expect(response.headers.get("Location")).toMatch(
          /^https:\/\/checkout\.stripe\.com\/pay\/cs_[\dA-Za-z]+(?:\?.*)?$/,
        );
        expect(checkoutSessionCalled).toEqual(true);
      },
    );
  });
});
