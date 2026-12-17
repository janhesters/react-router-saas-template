import { href, redirect } from "react-router";

import type { Route } from "./+types/auth.callback";
import { getInstance } from "~/features/localization/i18next-middleware.server";
import {
  getAcceptedEmailInviteOnboardingPath,
  getValidEmailInviteInfo,
} from "~/features/organizations/accept-email-invite/accept-email-invite-helpers.server";
import { destroyEmailInviteInfoSession } from "~/features/organizations/accept-email-invite/accept-email-invite-session.server";
import { getValidInviteLinkInfo } from "~/features/organizations/accept-invite-link/accept-invite-link-helpers.server";
import { destroyInviteLinkInfoSession } from "~/features/organizations/accept-invite-link/accept-invite-link-session.server";
import {
  acceptEmailInvite,
  acceptInviteLink,
} from "~/features/organizations/organizations-helpers.server";
import {
  retrieveAccountDeletionFromDatabaseBySupabaseUserId,
  retrieveUserAccountFromDatabaseBySupabaseUserId,
  upsertUserAccountInDatabaseBySupabaseUserId,
} from "~/features/user-accounts/user-accounts-model.server";
import {
  destroyAgeGateSession,
  getAgeGateStatusFromSession,
} from "~/features/user-authentication/registration/age-gate-session.server";
import { supabaseAdminClient } from "~/features/user-authentication/supabase.server";
import { getIsOAuthOnlySignup } from "~/features/user-authentication/user-authentication-helpers";
import { anonymousContext } from "~/features/user-authentication/user-authentication-middleware.server";
import { getVerifiedUserEmail } from "~/features/user-authentication/verified-email-helpers";
import { combineHeaders } from "~/utils/combine-headers.server";
import { getSearchParameterFromRequest } from "~/utils/get-search-parameter-from-request.server";
import { redirectWithToast } from "~/utils/toast.server";

export async function loader({ context, request }: Route.LoaderArgs) {
  try {
    const { supabase } = context.get(anonymousContext);
    const i18n = getInstance(context);
    const { headers: inviteLinkHeaders, inviteLinkInfo } =
      await getValidInviteLinkInfo(request);
    const { emailInviteInfo, headers: emailInviteHeaders } =
      await getValidEmailInviteInfo(request);

    const code = getSearchParameterFromRequest("code")(request);

    if (!code) {
      throw new Error("Missing code");
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      throw error;
    }

    if (!user) {
      throw new Error("User not found");
    }

    const { email } = user;

    if (!email) {
      throw new Error("User email not found");
    }

    const maybeUser = await retrieveUserAccountFromDatabaseBySupabaseUserId(
      user.id,
    );

    if (!maybeUser) {
      const deletion =
        await retrieveAccountDeletionFromDatabaseBySupabaseUserId(user.id);

      if (deletion) {
        throw new Response("This account has been deleted.", { status: 410 });
      }

      const ageGateStatus = await getAgeGateStatusFromSession(request);

      if (ageGateStatus !== "verified") {
        await supabase.auth.signOut();

        if (getIsOAuthOnlySignup(user)) {
          try {
            await supabaseAdminClient.auth.admin.deleteUser(user.id);
          } catch {
            // Best-effort cleanup of the unverified OAuth user.
          }
        }

        if (ageGateStatus === "blocked") {
          return redirect(href("/register"), {
            headers: combineHeaders(inviteLinkHeaders, emailInviteHeaders),
          });
        }

        return redirectWithToast(
          href("/register"),
          {
            description: i18n.t(
              "userAuthentication:register.ageGate.oauthRequiredDescription",
            ),
            title: i18n.t(
              "userAuthentication:register.ageGate.oauthRequiredTitle",
            ),
            type: "info",
          },
          {
            headers: combineHeaders(inviteLinkHeaders, emailInviteHeaders),
          },
        );
      }
    }

    const userProfile = await upsertUserAccountInDatabaseBySupabaseUserId({
      email,
      supabaseUserId: user.id,
    });

    if (maybeUser) {
      if (inviteLinkInfo || emailInviteInfo) {
        if (emailInviteInfo) {
          const acceptance = await acceptEmailInvite({
            emailInviteToken: emailInviteInfo.emailInviteToken,
            i18n,
            request,
            userAccountId: maybeUser.id,
            verifiedUserEmail: getVerifiedUserEmail(user),
          });

          if (acceptance.outcome === "rejected") {
            return redirect(href("/organizations"), {
              headers: combineHeaders(
                inviteLinkHeaders,
                await destroyEmailInviteInfoSession(request),
                await destroyInviteLinkInfoSession(request),
              ),
            });
          }

          const alreadyMember = acceptance.outcome === "alreadyMember";

          return redirectWithToast(
            href("/organizations/:organizationSlug/dashboard", {
              organizationSlug: acceptance.organization.slug,
            }),
            {
              description: i18n.t(
                alreadyMember
                  ? "organizations:acceptInviteLink.alreadyMemberToastDescription"
                  : "organizations:acceptInviteLink.joinSuccessToastDescription",
                { organizationName: acceptance.organization.name },
              ),
              title: i18n.t(
                alreadyMember
                  ? "organizations:acceptInviteLink.alreadyMemberToastTitle"
                  : "organizations:acceptInviteLink.joinSuccessToastTitle",
              ),
              type: alreadyMember ? "info" : "success",
            },
            {
              headers: combineHeaders(
                inviteLinkHeaders,
                await destroyEmailInviteInfoSession(request),
                await destroyInviteLinkInfoSession(request),
              ),
            },
          );
        } else if (inviteLinkInfo) {
          const { organizationId, organizationName, organizationSlug } =
            inviteLinkInfo;

          const acceptance = await acceptInviteLink({
            i18n,
            inviteLinkId: inviteLinkInfo.inviteLinkId,
            inviteLinkToken: inviteLinkInfo.inviteLinkToken,
            organizationId,
            request,
            userAccountId: maybeUser.id,
          });
          const alreadyMember = acceptance.outcome === "alreadyMember";

          return redirectWithToast(
            href("/organizations/:organizationSlug/dashboard", {
              organizationSlug,
            }),
            {
              description: i18n.t(
                alreadyMember
                  ? "organizations:acceptInviteLink.alreadyMemberToastDescription"
                  : "organizations:acceptInviteLink.joinSuccessToastDescription",
                { organizationName },
              ),
              title: i18n.t(
                alreadyMember
                  ? "organizations:acceptInviteLink.alreadyMemberToastTitle"
                  : "organizations:acceptInviteLink.joinSuccessToastTitle",
              ),
              type: alreadyMember ? "info" : "success",
            },
            {
              headers: combineHeaders(
                emailInviteHeaders,
                await destroyEmailInviteInfoSession(request),
                await destroyInviteLinkInfoSession(request),
              ),
            },
          );
        }
      }

      return redirect(href("/organizations"), {
        headers: combineHeaders(inviteLinkHeaders, emailInviteHeaders),
      });
    }

    const ageGateClearHeaders = await destroyAgeGateSession(request);

    if (emailInviteInfo) {
      const acceptance = await acceptEmailInvite({
        emailInviteToken: emailInviteInfo.emailInviteToken,
        i18n,
        request,
        userAccountId: userProfile.id,
        verifiedUserEmail: getVerifiedUserEmail(user),
      });
      const onboardingPath =
        acceptance.outcome === "rejected"
          ? href("/onboarding")
          : getAcceptedEmailInviteOnboardingPath(acceptance.organization.slug);

      return redirect(onboardingPath, {
        headers: combineHeaders(
          ageGateClearHeaders,
          inviteLinkHeaders,
          await destroyEmailInviteInfoSession(request),
          await destroyInviteLinkInfoSession(request),
        ),
      });
    } else if (inviteLinkInfo) {
      const acceptance = await acceptInviteLink({
        i18n,
        inviteLinkId: inviteLinkInfo.inviteLinkId,
        inviteLinkToken: inviteLinkInfo.inviteLinkToken,
        organizationId: inviteLinkInfo.organizationId,
        request,
        userAccountId: userProfile.id,
      });

      if (acceptance.outcome === "alreadyMember") {
        return redirectWithToast(
          href("/organizations/:organizationSlug/dashboard", {
            organizationSlug: inviteLinkInfo.organizationSlug,
          }),
          {
            description: i18n.t(
              "organizations:acceptInviteLink.alreadyMemberToastDescription",
              { organizationName: inviteLinkInfo.organizationName },
            ),
            title: i18n.t(
              "organizations:acceptInviteLink.alreadyMemberToastTitle",
            ),
            type: "info",
          },
          {
            headers: combineHeaders(
              ageGateClearHeaders,
              emailInviteHeaders,
              await destroyInviteLinkInfoSession(request),
            ),
          },
        );
      }
    }

    return redirect(href("/onboarding"), {
      headers: combineHeaders(
        ageGateClearHeaders,
        inviteLinkHeaders,
        emailInviteHeaders,
      ),
    });
  } catch (error) {
    console.log(error);
    throw error;
  }
}
