import { createCookieSessionStorage } from "react-router";
import { z } from "zod";

import {
  AGE_GATE_BLOCK_MAX_AGE_SECONDS,
  AGE_GATE_SESSION_NAME,
  AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
} from "./registration-constants";

const AGE_GATE_STATUS_KEY = "status";
const AGE_GATE_EXPIRES_AT_KEY = "expiresAt";

const ageGateStatusSchema = z.enum(["blocked", "verified"]);

export type AgeGateStatus = z.infer<typeof ageGateStatusSchema>;

const ageGateSessionSchema = z.object({
  [AGE_GATE_EXPIRES_AT_KEY]: z.number().int(),
  [AGE_GATE_STATUS_KEY]: ageGateStatusSchema,
});

type AgeGateSessionData = z.infer<typeof ageGateSessionSchema>;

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

async function createAgeGateCookie({
  maxAgeSeconds,
  status,
}: {
  maxAgeSeconds: number;
  status: AgeGateStatus;
}): Promise<string> {
  const session = await getSession();
  session.set(AGE_GATE_STATUS_KEY, status);
  session.set(AGE_GATE_EXPIRES_AT_KEY, Date.now() + maxAgeSeconds * 1000);
  return commitSession(session, { maxAge: maxAgeSeconds });
}

/**
 * Creates a signed HttpOnly cookie header blocking immediate registration
 * retries after an underage date of birth is submitted (COPPA neutral age
 * screen). Stores only the blocked state, never the user's birthdate or email.
 *
 * @returns Cookie string for a `Set-Cookie` header.
 */
export async function createAgeGateBlockedCookie(): Promise<string> {
  return createAgeGateCookie({
    maxAgeSeconds: AGE_GATE_BLOCK_MAX_AGE_SECONDS,
    status: "blocked",
  });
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
  return createAgeGateCookie({
    maxAgeSeconds: AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
    status: "verified",
  });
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
 * Reads and validates the signed age-gate session status from a request. The
 * server enforces the signed expiry itself, so a replayed cookie stops
 * counting once its lifetime ends, whatever the browser kept.
 *
 * @param request - Incoming HTTP request.
 * @returns `"blocked"`, `"verified"`, or `undefined` when absent, tampered or
 * expired.
 */
export async function getAgeGateStatusFromSession(
  request: Request,
): Promise<AgeGateStatus | undefined> {
  const session = await getSession(request.headers.get("Cookie"));
  const result = ageGateSessionSchema.safeParse({
    [AGE_GATE_EXPIRES_AT_KEY]: session.get(AGE_GATE_EXPIRES_AT_KEY),
    [AGE_GATE_STATUS_KEY]: session.get(AGE_GATE_STATUS_KEY),
  });

  if (!result.success || result.data[AGE_GATE_EXPIRES_AT_KEY] <= Date.now()) {
    return undefined;
  }

  return result.data[AGE_GATE_STATUS_KEY];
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
