import { describe, expect, test } from "vitest";

import {
  createAgeGateBlockedHeaders,
  createAgeGateVerifiedHeaders,
  destroyAgeGateSession,
  getAgeGateStatusFromSession,
} from "./age-gate-session.server";
import { AGE_GATE_SESSION_NAME } from "./registration-constants";

const mapHeaders = (headers: Headers): Headers | undefined => {
  const cookie = headers.get("Set-Cookie");
  return cookie ? new Headers({ Cookie: cookie }) : undefined;
};

describe("Age Gate Session", () => {
  test("given: no age-gate cookie on request, should: return undefined", async () => {
    const request = new Request("http://example.com/register");

    const actual = await getAgeGateStatusFromSession(request);
    const expected = undefined;

    expect(actual).toEqual(expected);
  });

  test("given: a blocked age-gate cookie, should: store HttpOnly cookie and read back blocked", async () => {
    const headers = await createAgeGateBlockedHeaders();
    const cookieHeader = headers.get("Set-Cookie");

    expect(cookieHeader).toContain(`${AGE_GATE_SESSION_NAME}=`);
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");
    expect(cookieHeader).toContain("Max-Age=86400");

    const request = new Request("http://example.com/register", {
      headers: mapHeaders(headers),
    });
    const actual = await getAgeGateStatusFromSession(request);
    const expected = "blocked";

    expect(actual).toEqual(expected);
  });

  test("given: a verified age-gate cookie, should: store short-lived HttpOnly cookie and read back verified", async () => {
    const headers = await createAgeGateVerifiedHeaders();
    const cookieHeader = headers.get("Set-Cookie");

    expect(cookieHeader).toContain(`${AGE_GATE_SESSION_NAME}=`);
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("Max-Age=1800");

    const request = new Request("http://example.com/auth/callback", {
      headers: mapHeaders(headers),
    });
    const actual = await getAgeGateStatusFromSession(request);
    const expected = "verified";

    expect(actual).toEqual(expected);
  });

  test("given: a tampered age-gate cookie, should: return undefined", async () => {
    const request = new Request("http://example.com/register", {
      headers: { Cookie: `${AGE_GATE_SESSION_NAME}=forged-value` },
    });

    const actual = await getAgeGateStatusFromSession(request);
    const expected = undefined;

    expect(actual).toEqual(expected);
  });

  test("given: an existing verified session, should: expire the cookie on destroy", async () => {
    const headers = await createAgeGateVerifiedHeaders();
    const request = new Request("http://example.com/auth/callback", {
      headers: mapHeaders(headers),
    });

    const destroyHeaders = await destroyAgeGateSession(request);
    const destroyedRequest = new Request("http://example.com/auth/callback", {
      headers: mapHeaders(destroyHeaders),
    });

    const actual = await getAgeGateStatusFromSession(destroyedRequest);
    const expected = undefined;

    expect(actual).toEqual(expected);
  });
});
