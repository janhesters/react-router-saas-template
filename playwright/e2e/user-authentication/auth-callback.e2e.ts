import type { Page } from "@playwright/test";
import { href } from "react-router";

import { expect, test } from "../../fixtures";
import {
  getPath,
  setupAgeGateBlockedCookie,
  setupAgeGateVerifiedCookie,
  setupEmailInviteCookie,
  setupInviteLinkCookie,
} from "../../utils";
import { priceLookupKeysByTierAndInterval } from "~/features/billing/billing-constants";
import { EMAIL_INVITE_INFO_SESSION_NAME } from "~/features/organizations/accept-email-invite/accept-email-invite-constants";
import { getAcceptedEmailInviteOnboardingPath } from "~/features/organizations/accept-email-invite/accept-email-invite-helpers.server";
import { INVITE_LINK_INFO_SESSION_NAME } from "~/features/organizations/accept-invite-link/accept-invite-link-constants";
import { retrieveInviteLinkUseFromDatabaseByUserIdAndLinkId } from "~/features/organizations/accept-invite-link/invite-link-use-model.server";
import { retrieveOrganizationMembershipFromDatabaseByUserIdAndOrganizationId } from "~/features/organizations/organization-membership-model.server";
import {
  retrieveEmailInviteLinkFromDatabaseById,
  saveOrganizationEmailInviteLinkToDatabase,
} from "~/features/organizations/organizations-email-invite-link-model.server";
import {
  createPopulatedOrganizationEmailInviteLink,
  createPopulatedOrganizationInviteLink,
} from "~/features/organizations/organizations-factories.server";
import { saveOrganizationInviteLinkToDatabase } from "~/features/organizations/organizations-invite-link-model.server";
import { createPopulatedUserAccount } from "~/features/user-accounts/user-accounts-factories.server";
import {
  deleteUserAccountFromDatabaseById,
  retrieveUserAccountFromDatabaseByEmail,
} from "~/features/user-accounts/user-accounts-model.server";
import { stringifyAuthCodeData } from "~/test/mocks/handlers/supabase/auth";
import {
  createUserWithOrgAndAddAsMember,
  teardownOrganizationAndMember,
} from "~/test/test-utils";

const path = "/auth/callback";

/**
 * Sets up the code verifier cookie required for PKCE flow.
 * This simulates what happens when a user initiates OAuth login.
 *
 * The value mirrors how `@supabase/ssr` persists storage items: auth-js
 * JSON-stringifies storage values (and treats non-JSON values as absent),
 * and the cookie layer base64url-encodes them with a `base64-` prefix.
 */
async function setupCodeVerifierCookie({ page }: { page: Page }) {
  const regex = /https:\/\/([^.]+)/;
  const projectReference =
    regex.exec(process.env.VITE_SUPABASE_URL ?? "")?.[1] ?? "default";

  await page.context().addCookies([
    {
      domain: "localhost",
      name: `sb-${projectReference}-auth-token-code-verifier`,
      path: "/",
      value: `base64-${Buffer.from(JSON.stringify("test-code-verifier")).toString("base64url")}`,
    },
  ]);
}

test.describe(`${path} API route`, () => {
  test("given: a valid code for a new user without age-gate verification, should: redirect to register without creating a user account", async ({
    page,
  }) => {
    await setupCodeVerifierCookie({ page });

    const { email } = createPopulatedUserAccount();
    const code = stringifyAuthCodeData({ email, provider: "google" });

    await page.goto(`${path}?code=${code}`);

    expect(getPath(page)).toEqual("/register");
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(/complete registration/i),
    ).toBeVisible();

    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).toBeNull();
  });

  test("given: a valid code for a new user with a blocked age-gate cookie, should: redirect to register blocked screen without creating a user account", async ({
    page,
  }) => {
    await setupCodeVerifierCookie({ page });
    await setupAgeGateBlockedCookie({ page });

    const { email } = createPopulatedUserAccount();
    const code = stringifyAuthCodeData({ email, provider: "google" });

    await page.goto(`${path}?code=${code}`);

    expect(getPath(page)).toEqual("/register");
    await expect(
      page.getByRole("heading", { name: /unable to create an account/i }),
    ).toBeVisible();

    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).toBeNull();
  });

  test("given: a valid code for a new user, should: create user account and redirect to onboarding page", async ({
    page,
  }) => {
    // Set up the code verifier and age-gate verified cookies first.
    await setupCodeVerifierCookie({ page });
    await setupAgeGateVerifiedCookie({ page });

    // Use a code that includes 'google' to simulate Google OAuth. The email
    // will be used to create a mock user in the mock handler.
    const { email } = createPopulatedUserAccount();
    const code = stringifyAuthCodeData({ email, provider: "google" });

    // Navigate to the callback page with code.
    await page.goto(`${path}?code=${code}`);

    // Verify we're on the onboarding page.
    expect(getPath(page)).toEqual("/onboarding/user-account");

    // Get the created user account from the database.
    // Note: The mock handler for `exchangeCodeForSession` returns a user based
    // on the code.
    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).not.toBeNull();

    // Clean up if user was created.
    if (userAccount) {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    }
  });

  test("given: a code for an existing user, should: redirect to organizations page", async ({
    page,
  }) => {
    // Create an existing user account first.
    const { organization, user } = await createUserWithOrgAndAddAsMember();

    // Set up the code verifier cookie.
    await setupCodeVerifierCookie({ page });

    const code = stringifyAuthCodeData({
      email: user.email,
      id: user.supabaseUserId,
      provider: "google",
    });

    // Navigate to callback with code.
    await page.goto(`${path}?code=${code}`);

    // Verify we're on the organizations page.
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );

    // Clean up.
    await teardownOrganizationAndMember({ organization, user });
  });

  test("given: a valid code for a new user with an active invite link cookie, should: create their account, add them to the organization, show a success toast, and clear the invite link cookie", async ({
    page,
  }) => {
    // Create organization and invite link
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember();
    const link = createPopulatedOrganizationInviteLink({
      creatorId: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationInviteLinkToDatabase(link);

    // Set up the code verifier and age-gate verified cookies
    await setupCodeVerifierCookie({ page });
    await setupAgeGateVerifiedCookie({ page });

    // Generate email for the new user and create auth code
    const { email } = createPopulatedUserAccount();
    const code = stringifyAuthCodeData({ email, provider: "google" });

    // Set the invite link cookie
    await setupInviteLinkCookie({
      link: { expiresAt: link.expiresAt, inviteLinkToken: link.token },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to onboarding page
    await expect(
      page.getByRole("heading", { level: 1, name: /create your account/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(`/onboarding/user-account`);

    // Verify the user account was created
    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).not.toBeNull();
    expect(userAccount?.email).toEqual(email);

    // Enter the account details
    const { name } = createPopulatedUserAccount();
    await page.getByRole("textbox", { name: /name/i }).fill(name);
    await page.getByRole("button", { name: /continue/i }).click();

    // Verify success toast
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );
    await expect(
      page
        .getByRole("region", {
          name: /notifications/i,
        })
        .getByText(/successfully joined organization/i),
    ).toBeVisible();

    // Verify invite link cookie is cleared
    const cookies = await page.context().cookies();
    const inviteLinkCookie = cookies.find(
      (cookie) => cookie.name === INVITE_LINK_INFO_SESSION_NAME,
    );
    expect(inviteLinkCookie).toBeUndefined();

    // Cleanup
    if (userAccount) {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    }
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: a code for an existing user with an active invite link cookie, should: add them to the organization and show success toast", async ({
    page,
  }) => {
    // Create organization and invite link
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember();
    const link = createPopulatedOrganizationInviteLink({
      creatorId: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationInviteLinkToDatabase(link);

    // Create the existing user that will log in
    const { organization: existingOrg, user: existingUser } =
      await createUserWithOrgAndAddAsMember();

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for existing user
    const code = stringifyAuthCodeData({
      email: existingUser.email,
      id: existingUser.supabaseUserId,
      provider: "google",
    });

    // Set the invite link cookie
    await setupInviteLinkCookie({
      link: { expiresAt: link.expiresAt, inviteLinkToken: link.token },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to organization dashboard
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );

    // Verify success toast
    await expect(
      page
        .getByRole("region", {
          name: /notifications/i,
        })
        .getByText(/successfully joined organization/i),
    ).toBeVisible();

    // Verify invite link cookie is cleared
    const cookies = await page.context().cookies();
    const inviteLinkCookie = cookies.find(
      (cookie) => cookie.name === INVITE_LINK_INFO_SESSION_NAME,
    );
    expect(inviteLinkCookie).toBeUndefined();

    // Cleanup
    await teardownOrganizationAndMember({
      organization: existingOrg,
      user: existingUser,
    });
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: an OAuth login with an invite link for a full organization the user already belongs to, should: redirect with an informational toast and clear the invite cookie", async ({
    page,
  }) => {
    // Create organization and user who is already a member
    const { organization, user } = await createUserWithOrgAndAddAsMember({
      lookupKey: priceLookupKeysByTierAndInterval.low.annual,
    });

    const originalMembership =
      await retrieveOrganizationMembershipFromDatabaseByUserIdAndOrganizationId(
        {
          organizationId: organization.id,
          userId: user.id,
        },
      );

    // Create an invite link for the same organization
    const link = createPopulatedOrganizationInviteLink({
      creatorId: user.id,
      organizationId: organization.id,
    });
    await saveOrganizationInviteLinkToDatabase(link);

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for the same user
    const code = stringifyAuthCodeData({
      email: user.email,
      id: user.supabaseUserId,
      provider: "google",
    });

    // Set the invite link cookie
    await setupInviteLinkCookie({
      link: { expiresAt: link.expiresAt, inviteLinkToken: link.token },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to organization dashboard
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(
          new RegExp(`You are already a member of ${organization.name}`, "i"),
        ),
    ).toBeVisible();

    // Verify invite link cookie is cleared
    const cookies = await page.context().cookies();
    const inviteLinkCookie = cookies.find(
      (cookie) => cookie.name === INVITE_LINK_INFO_SESSION_NAME,
    );
    expect(inviteLinkCookie).toBeUndefined();

    expect(
      await retrieveOrganizationMembershipFromDatabaseByUserIdAndOrganizationId(
        {
          organizationId: organization.id,
          userId: user.id,
        },
      ),
    ).toEqual(originalMembership);
    expect(
      await retrieveInviteLinkUseFromDatabaseByUserIdAndLinkId({
        inviteLinkId: link.id,
        userId: user.id,
      }),
    ).toBeNull();

    await teardownOrganizationAndMember({ organization, user });
  });

  test("given: no code parameter, should: return an error", async ({
    request,
  }) => {
    // Make request without code.
    const response = await request.get(path);

    // Verify response.
    expect(response.status()).toEqual(500);
  });

  test("given: an invalid code, should: return an error", async ({
    request,
  }) => {
    // Make request with invalid code.
    const response = await request.get(`${path}?code=invalid_code`);

    // Verify response.
    expect(response.status()).toEqual(500);
  });

  test("given: a valid code for a new user with an active email invite cookie, should: create their account, add them to the organization, show a success toast, and clear the email invite cookie", async ({
    page,
  }) => {
    // Generate email for the new user
    const { email } = createPopulatedUserAccount();

    // Create organization and email invite bound to the new user's email
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember();
    const invite = createPopulatedOrganizationEmailInviteLink({
      email,
      invitedById: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    // Set up the code verifier and age-gate verified cookies first.
    await setupCodeVerifierCookie({ page });
    await setupAgeGateVerifiedCookie({ page });

    // Create auth code for the new user
    const code = stringifyAuthCodeData({ email, provider: "google" });

    // Set the email invite cookie
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to onboarding page
    await expect(
      page.getByRole("heading", { level: 1, name: /create your account/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      getAcceptedEmailInviteOnboardingPath(organization.slug),
    );

    // Verify the user account was created
    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).not.toBeNull();
    expect(userAccount?.email).toEqual(email);

    // Enter the account details
    const { name } = createPopulatedUserAccount();
    await page.getByRole("textbox", { name: /name/i }).fill(name);
    await page.getByRole("button", { name: /continue/i }).click();

    // Verify success toast
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );
    await expect(
      page
        .getByRole("region", {
          name: /notifications/i,
        })
        .getByText(/successfully joined organization/i),
    ).toBeVisible();

    // Verify email invite cookie is cleared
    const cookies = await page.context().cookies();
    const emailInviteCookie = cookies.find(
      (cookie) => cookie.name === EMAIL_INVITE_INFO_SESSION_NAME,
    );
    expect(emailInviteCookie).toBeUndefined();

    // Cleanup
    if (userAccount) {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    }
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: a code for an existing user with an active email invite cookie, should: add them to the organization and show success toast", async ({
    page,
  }) => {
    // Create organization that the user will be invited to
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember();

    // Create the existing user that will log in
    const { organization: existingOrg, user: existingUser } =
      await createUserWithOrgAndAddAsMember();

    // Create an email invite bound to the existing user's email
    const invite = createPopulatedOrganizationEmailInviteLink({
      email: existingUser.email,
      invitedById: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for existing user
    const code = stringifyAuthCodeData({
      email: existingUser.email,
      id: existingUser.supabaseUserId,
      provider: "google",
    });

    // Set the email invite cookie
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to organization dashboard
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );

    // Verify success toast
    await expect(
      page
        .getByRole("region", {
          name: /notifications/i,
        })
        .getByText(/successfully joined organization/i),
    ).toBeVisible();

    // Verify email invite cookie is cleared
    const cookies = await page.context().cookies();
    const emailInviteCookie = cookies.find(
      (cookie) => cookie.name === EMAIL_INVITE_INFO_SESSION_NAME,
    );
    expect(emailInviteCookie).toBeUndefined();

    // Cleanup
    await teardownOrganizationAndMember({
      organization: existingOrg,
      user: existingUser,
    });
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: an OAuth callback whose verified email does not match the active email invite, should: reject the invite and clear its cookie", async ({
    page,
  }) => {
    const { organization: invitedOrganization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember();
    const { organization: existingOrganization, user: existingUser } =
      await createUserWithOrgAndAddAsMember();
    const invite = createPopulatedOrganizationEmailInviteLink({
      email: "intended-recipient@example.com",
      invitedById: invitingUser.id,
      organizationId: invitedOrganization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    await setupCodeVerifierCookie({ page });
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    const code = stringifyAuthCodeData({
      email: existingUser.email,
      id: existingUser.supabaseUserId,
      provider: "google",
    });
    await page.goto(`${path}?code=${code}`);

    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${existingOrganization.slug}/dashboard`,
    );

    const membership =
      await retrieveOrganizationMembershipFromDatabaseByUserIdAndOrganizationId(
        {
          organizationId: invitedOrganization.id,
          userId: existingUser.id,
        },
      );
    expect(membership).toBeNull();

    const storedInvite = await retrieveEmailInviteLinkFromDatabaseById(
      invite.id,
    );
    expect(storedInvite?.deactivatedAt).toBeNull();

    const cookies = await page.context().cookies();
    expect(
      cookies.find((cookie) => cookie.name === EMAIL_INVITE_INFO_SESSION_NAME),
    ).toBeUndefined();

    await teardownOrganizationAndMember({
      organization: existingOrganization,
      user: existingUser,
    });
    await teardownOrganizationAndMember({
      organization: invitedOrganization,
      user: invitingUser,
    });
  });

  test("given: a code for an existing user with an active email invite cookie for an organization that the user is already a member of, should: redirect them to the organization's dashboard and show a toast", async ({
    page,
  }) => {
    // Create organization and user who is already a member
    const { organization, user } = await createUserWithOrgAndAddAsMember();

    // Create an email invite for the same organization
    const invite = createPopulatedOrganizationEmailInviteLink({
      email: user.email,
      invitedById: user.id,
      organizationId: organization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for the same user
    const code = stringifyAuthCodeData({
      email: user.email,
      id: user.supabaseUserId,
      provider: "google",
    });

    // Set the email invite cookie
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify redirect to organization dashboard
    await expect(
      page.getByRole("heading", { level: 1, name: /dashboard/i }),
    ).toBeVisible();
    expect(getPath(page)).toEqual(
      `/organizations/${organization.slug}/dashboard`,
    );

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(
          new RegExp(`You are already a member of ${organization.name}`, "i"),
        ),
    ).toBeVisible();

    // Verify email invite cookie is cleared
    const cookies = await page.context().cookies();
    const emailInviteCookie = cookies.find(
      (cookie) => cookie.name === EMAIL_INVITE_INFO_SESSION_NAME,
    );
    expect(emailInviteCookie).toBeUndefined();

    // Cleanup
    await teardownOrganizationAndMember({ organization, user });
  });

  test("given: a valid code for a new user with an active invite link cookie for an organization that is already full, should: NOT let the user join the organization and show a toast with a message letting the user know what is happening", async ({
    page,
  }) => {
    // Create organization with the low tier plan (1 seat limit)
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember({
        lookupKey: priceLookupKeysByTierAndInterval.low.annual,
      });

    // Create an invite link for this organization
    const link = createPopulatedOrganizationInviteLink({
      creatorId: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationInviteLinkToDatabase(link);

    // Set up the code verifier and age-gate verified cookies
    await setupCodeVerifierCookie({ page });
    await setupAgeGateVerifiedCookie({ page });

    // Generate email for the new user and create auth code
    const { email } = createPopulatedUserAccount();
    const code = stringifyAuthCodeData({ email, provider: "google" });

    // Set the invite link cookie
    await setupInviteLinkCookie({
      link: { expiresAt: link.expiresAt, inviteLinkToken: link.token },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(/organization has reached its member limit/i),
    ).toBeVisible();

    // Verify we're still on the same page (not redirected)
    expect(getPath(page)).toEqual(
      `${href("/organizations/invite-link")}?token=${link.token}`,
    );

    // Verify the user account was created
    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).not.toBeNull();
    expect(userAccount?.email).toEqual(email);

    // Cleanup
    if (userAccount) {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    }
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: a valid code for a new user with an active email invite cookie for an organization that is already full, should: NOT let the user join the organization and show a toast with a message letting the user know what is happening", async ({
    page,
  }) => {
    // Create organization with the low tier plan (1 seat limit)
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember({
        lookupKey: priceLookupKeysByTierAndInterval.low.annual,
      });

    // Generate email for the new user
    const { email } = createPopulatedUserAccount();

    // Create an email invite for this organization bound to the new user's
    // email
    const invite = createPopulatedOrganizationEmailInviteLink({
      email,
      invitedById: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    // Set up the code verifier and age-gate verified cookies
    await setupCodeVerifierCookie({ page });
    await setupAgeGateVerifiedCookie({ page });

    // Create auth code for the new user
    const code = stringifyAuthCodeData({ email, provider: "google" });

    // Set the email invite cookie
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(/organization has reached its member limit/i),
    ).toBeVisible();

    // Verify we're still on the same page (not redirected)
    expect(getPath(page)).toEqual(
      `${href("/organizations/email-invite")}?token=${invite.token}`,
    );

    // Verify the user account was created
    const userAccount = await retrieveUserAccountFromDatabaseByEmail(email);
    expect(userAccount).not.toBeNull();
    expect(userAccount?.email).toEqual(email);

    // Cleanup
    if (userAccount) {
      await deleteUserAccountFromDatabaseById(userAccount.id);
    }
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: a code for an existing user with an active invite link cookie for an organization that is already full, should: NOT let the user join the organization and show a toast with a message letting the user know what is happening", async ({
    page,
  }) => {
    // Create organization with the low tier plan (1 seat limit)
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember({
        lookupKey: priceLookupKeysByTierAndInterval.low.annual,
      });

    // Create an invite link for this organization
    const link = createPopulatedOrganizationInviteLink({
      creatorId: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationInviteLinkToDatabase(link);

    // Create the existing user that will log in
    const { organization: existingOrg, user: existingUser } =
      await createUserWithOrgAndAddAsMember();

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for existing user
    const code = stringifyAuthCodeData({
      email: existingUser.email,
      id: existingUser.supabaseUserId,
      provider: "google",
    });

    // Set the invite link cookie
    await setupInviteLinkCookie({
      link: { expiresAt: link.expiresAt, inviteLinkToken: link.token },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(/organization has reached its member limit/i),
    ).toBeVisible();

    // Verify we're still on the same page (not redirected)
    expect(getPath(page)).toEqual(
      `${href("/organizations/invite-link")}?token=${link.token}`,
    );

    // Cleanup
    await teardownOrganizationAndMember({
      organization: existingOrg,
      user: existingUser,
    });
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });

  test("given: a code for an existing user with an active email invite cookie for an organization that is already full, should: NOT let the user join the organization and show a toast with a message letting the user know what is happening", async ({
    page,
  }) => {
    // Create organization with the low tier plan (1 seat limit)
    const { organization, user: invitingUser } =
      await createUserWithOrgAndAddAsMember({
        lookupKey: priceLookupKeysByTierAndInterval.low.annual,
      });

    // Create the existing user that will log in
    const { organization: existingOrg, user: existingUser } =
      await createUserWithOrgAndAddAsMember();

    // Create an email invite for this organization bound to the existing
    // user's email
    const invite = createPopulatedOrganizationEmailInviteLink({
      email: existingUser.email,
      invitedById: invitingUser.id,
      organizationId: organization.id,
    });
    await saveOrganizationEmailInviteLinkToDatabase(invite);

    // Set up the code verifier cookie
    await setupCodeVerifierCookie({ page });

    // Create auth code for existing user
    const code = stringifyAuthCodeData({
      email: existingUser.email,
      id: existingUser.supabaseUserId,
      provider: "google",
    });

    // Set the email invite cookie
    await setupEmailInviteCookie({
      invite: { emailInviteToken: invite.token, expiresAt: invite.expiresAt },
      page,
    });

    // Navigate to callback with code
    await page.goto(`${path}?code=${code}`);

    // Verify toast message
    await expect(
      page
        .getByRole("region", { name: /notifications/i })
        .getByText(/organization has reached its member limit/i),
    ).toBeVisible();

    // Verify we're still on the same page (not redirected)
    expect(getPath(page)).toEqual(
      `${href("/organizations/email-invite")}?token=${invite.token}`,
    );

    // Cleanup
    await teardownOrganizationAndMember({
      organization: existingOrg,
      user: existingUser,
    });
    await teardownOrganizationAndMember({ organization, user: invitingUser });
  });
});
