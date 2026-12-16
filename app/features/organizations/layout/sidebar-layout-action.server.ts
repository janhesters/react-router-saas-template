import { data, redirect } from "react-router";
import { safeRedirect } from "remix-utils/safe-redirect";
import { z } from "zod";

import { findOrganizationIfUserIsMemberById } from "../organizations-helpers.server";
import { organizationMembershipContext } from "../organizations-middleware.server";
import { switchSlugInRoute } from "./layout-helpers.server";
import { createCookieForOrganizationSwitcherSession } from "./organization-switcher-session.server";
import { SWITCH_ORGANIZATION_INTENT } from "./sidebar-layout-constants";
import { switchOrganizationSchema } from "./sidebar-layout-schemas";
import type { Route } from ".react-router/types/app/routes/_authenticated-routes+/organizations_+/$organizationSlug+/+types/_sidebar-layout";
import { OPEN_CHECKOUT_SESSION_INTENT } from "~/features/billing/billing-constants";
import { extractBaseUrl } from "~/features/billing/billing-helpers.server";
import { openCustomerCheckoutSessionSchema } from "~/features/billing/billing-schemas";
import { getBillingTermsUrl } from "~/features/billing/billing-terms.server";
import { createStripeCheckoutSession } from "~/features/billing/stripe-helpers.server";
import { retrieveStripePriceWithProductFromDatabaseByLookupKey } from "~/features/billing/stripe-prices-model.server";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import {
  MARK_ALL_NOTIFICATIONS_AS_READ_INTENT,
  MARK_ONE_NOTIFICATION_AS_READ_INTENT,
  NOTIFICATION_PANEL_OPENED_INTENT,
} from "~/features/notifications/notification-constants";
import {
  markAllUnreadNotificationsAsReadForUserAndOrganizationInDatabaseById,
  markNotificationAsReadForUserAndOrganizationInDatabaseById,
  updateNotificationPanelLastOpenedAtForUserAndOrganizationInDatabaseById,
} from "~/features/notifications/notifications-model.server";
import {
  markAllAsReadSchema,
  markOneAsReadSchema,
  notificationPanelOpenedSchema,
} from "~/features/notifications/notifications-schemas";
import { OrganizationMembershipRole } from "~/generated/client";
import { getIsDataWithResponseInit } from "~/utils/get-is-data-with-response-init.server";
import { requestToUrl } from "~/utils/get-search-parameter-from-request.server";
import { conflict, forbidden, notFound } from "~/utils/http-responses.server";
import { validateFormData } from "~/utils/validate-form-data.server";

const schema = z.discriminatedUnion("intent", [
  markAllAsReadSchema,
  markOneAsReadSchema,
  notificationPanelOpenedSchema,
  switchOrganizationSchema,
  openCustomerCheckoutSessionSchema,
]);

export async function sidebarLayoutAction({
  context,
  request,
}: Route.ActionArgs) {
  try {
    const { organization, role, user } = context.get(
      organizationMembershipContext,
    );
    const result = await validateFormData(request, schema);
    if (!result.success) return result.response;

    const body = result.data;

    switch (body.intent) {
      case SWITCH_ORGANIZATION_INTENT: {
        const { organization } = findOrganizationIfUserIsMemberById(
          user,
          body.organizationId,
        );
        const cookie = await createCookieForOrganizationSwitcherSession(
          request,
          organization.id,
        );
        return redirect(
          safeRedirect(switchSlugInRoute(body.currentPath, organization.slug)),
          { headers: { "Set-Cookie": cookie } },
        );
      }

      case MARK_ALL_NOTIFICATIONS_AS_READ_INTENT: {
        await markAllUnreadNotificationsAsReadForUserAndOrganizationInDatabaseById(
          { organizationId: organization.id, userId: user.id },
        );
        return {};
      }

      case MARK_ONE_NOTIFICATION_AS_READ_INTENT: {
        const result =
          await markNotificationAsReadForUserAndOrganizationInDatabaseById({
            organizationId: organization.id,
            recipientId: body.recipientId,
            userId: user.id,
          });

        if (result === null) {
          return notFound({});
        }

        return {};
      }

      case NOTIFICATION_PANEL_OPENED_INTENT: {
        await updateNotificationPanelLastOpenedAtForUserAndOrganizationInDatabaseById(
          { organizationId: organization.id, userId: user.id },
        );
        return {};
      }

      case OPEN_CHECKOUT_SESSION_INTENT: {
        if (role === OrganizationMembershipRole.member) {
          return forbidden();
        }

        if (!getBillingTermsUrl()) {
          return data(
            { message: "Paid checkout is unavailable" },
            { status: 503 },
          );
        }

        if (organization.stripeSubscriptions[0]) {
          return conflict();
        }

        const price =
          await retrieveStripePriceWithProductFromDatabaseByLookupKey(
            body.lookupKey,
          );

        if (!price) {
          throw new Error("Price not found");
        }

        if (organization._count.memberships > price.product.maxSeats) {
          return conflict();
        }

        const baseUrl = extractBaseUrl(requestToUrl(request));

        const checkoutSession = await createStripeCheckoutSession({
          baseUrl,
          interval: price.interval,
          language: getInstance(context).language,
          organizationId: organization.id,
          priceId: price.stripeId,
          purchasedById: user.id,
          seatsUsed: organization._count.memberships,
        });

        // oxlint-disable-next-line typescript/no-non-null-assertion -- Checkout sessions always have a URL
        return redirect(checkoutSession.url!);
      }
    }
  } catch (error) {
    if (getIsDataWithResponseInit(error)) {
      return error;
    }

    throw error;
  }
}
