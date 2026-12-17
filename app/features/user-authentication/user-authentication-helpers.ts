import type { AuthOtpResponse, User } from "@supabase/supabase-js";

export function getIsAgeGateBlocked(
  data: unknown,
): data is { isAgeGateBlocked: true } {
  if (typeof data !== "object" || data === null) {
    return false;
  }

  return "isAgeGateBlocked" in data && data.isAgeGateBlocked === true;
}

export function getIsAwaitingEmailConfirmation(
  data: unknown,
): data is AuthOtpResponse["data"] & { email: string } {
  if (typeof data !== "object" || data === null) {
    return false;
  }

  return (
    "session" in data &&
    "user" in data &&
    "email" in data &&
    data.session === null &&
    data.user === null &&
    typeof data.email === "string"
  );
}

/**
 * Tells whether a Supabase user exists only through an OAuth provider, so the
 * auth callback may delete it when its signup skipped the age gate. A user who
 * also has an email identity came through the age-gated email signup earlier
 * and is left in place.
 *
 * @param user - The Supabase user's identities.
 * @returns `true` when every known identity is an OAuth provider.
 */
export function getIsOAuthOnlySignup({
  identities,
}: {
  identities?: Pick<NonNullable<User["identities"]>[number], "provider">[];
}): boolean {
  if (!identities || identities.length === 0) {
    return false;
  }

  return identities.every(({ provider }) => provider !== "email");
}
