import { createCookieSessionStorage } from "react-router";
import { z } from "zod";

import {
  AGE_GATE_BLOCK_MAX_AGE_SECONDS,
  AGE_GATE_SESSION_NAME,
  AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
} from "./registration-constants";

const AGE_GATE_STATUS_KEY = "status";

const ageGateStatusSchema = z.enum(["blocked", "verified"]);

export type AgeGateStatus = z.infer<typeof ageGateStatusSchema>;

type AgeGateSessionData = {
  [AGE_GATE_STATUS_KEY]: AgeGateStatus;
};

const { commitSession, destroySession, getSession } =
  createCookieSessionStorage<AgeGateSessionData>({
    cookie: {
      httpOnly: true,
      name: AGE_GATE_SESSION_NAME,
      path: "/",
      sameSite: "lax",
      secrets: [process.env.COOKIE_SECRET],
      secure: process.env.NODE_ENV === "production",
    },
  });

/**
 * Creates a signed HttpOnly cookie header blocking immediate registration
 * retries after an underage date of birth is submitted (COPPA neutral age
 * screen). Stores only the blocked state, never the user's birthdate or email.
 *
 * @returns Cookie string for a `Set-Cookie` header.
 */
export async function createAgeGateBlockedCookie(): Promise<string> {
  const session = await getSession();
  session.set(AGE_GATE_STATUS_KEY, "blocked");
  return commitSession(session, { maxAge: AGE_GATE_BLOCK_MAX_AGE_SECONDS });
}

/**
 * Creates headers carrying the signed COPPA age-gate blocked cookie.
 *
 * @returns `Headers` with `Set-Cookie` for the blocked age-gate session.
 */
export async function createAgeGateBlockedHeaders(): Promise<Headers> {
  return new Headers({ "Set-Cookie": await createAgeGateBlockedCookie() });
}

/**
 * Creates a short-lived signed HttpOnly cookie confirming the visitor passed
 * the signup age gate before an OAuth redirect.
 *
 * @returns Cookie string for a `Set-Cookie` header.
 */
export async function createAgeGateVerifiedCookie(): Promise<string> {
  const session = await getSession();
  session.set(AGE_GATE_STATUS_KEY, "verified");
  return commitSession(session, { maxAge: AGE_GATE_VERIFIED_MAX_AGE_SECONDS });
}

/**
 * Creates headers carrying the signed COPPA age-gate verified cookie.
 *
 * @returns `Headers` with `Set-Cookie` for the verified age-gate session.
 */
export async function createAgeGateVerifiedHeaders(): Promise<Headers> {
  return new Headers({ "Set-Cookie": await createAgeGateVerifiedCookie() });
}

/**
 * Reads and validates the signed age-gate session status from a request.
 *
 * @param request - Incoming HTTP request.
 * @returns `"blocked"`, `"verified"`, or `undefined` when absent or tampered.
 */
export async function getAgeGateStatusFromSession(
  request: Request,
): Promise<AgeGateStatus | undefined> {
  const session = await getSession(request.headers.get("Cookie"));
  const result = ageGateStatusSchema.safeParse(
    session.get(AGE_GATE_STATUS_KEY),
  );
  return result.success ? result.data : undefined;
}

/**
 * Returns headers that expire the age-gate session cookie.
 *
 * @param request - Incoming HTTP request.
 * @returns `Headers` with `Set-Cookie` clearing the age-gate session.
 */
export async function destroyAgeGateSession(
  request: Request,
): Promise<Headers> {
  const session = await getSession(request.headers.get("Cookie"));
  return new Headers({ "Set-Cookie": await destroySession(session) });
}
