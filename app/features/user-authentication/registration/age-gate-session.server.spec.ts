import { afterEach, describe, expect, test, vi } from "vitest";

import {
  createAgeGateBlockedHeaders,
  createAgeGateVerifiedHeaders,
  destroyAgeGateSession,
  getAgeGateStatusFromSession,
} from "./age-gate-session.server";
import {
  AGE_GATE_BLOCK_MAX_AGE_SECONDS,
  AGE_GATE_SESSION_NAME,
  AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
} from "./registration-constants";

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

  describe("server-side expiry", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const readStatusAfter = async ({
      createHeaders,
      elapsedSeconds,
    }: {
      createHeaders: () => Promise<Headers>;
      elapsedSeconds: number;
    }) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const issuedAt = new Date("2026-12-17T12:00:00.000Z");
      vi.setSystemTime(issuedAt);
      const headers = await createHeaders();

      vi.setSystemTime(issuedAt.getTime() + elapsedSeconds * 1000);
      const request = new Request("http://example.com/register", {
        headers: mapHeaders(headers),
      });

      return getAgeGateStatusFromSession(request);
    };

    test("given: a verified cookie read just before its lifetime ends, should: read back verified", async () => {
      const actual = await readStatusAfter({
        createHeaders: createAgeGateVerifiedHeaders,
        elapsedSeconds: AGE_GATE_VERIFIED_MAX_AGE_SECONDS - 1,
      });
      const expected = "verified";

      expect(actual).toEqual(expected);
    });

    test("given: a verified cookie replayed after its lifetime ended, should: return undefined", async () => {
      const actual = await readStatusAfter({
        createHeaders: createAgeGateVerifiedHeaders,
        elapsedSeconds: AGE_GATE_VERIFIED_MAX_AGE_SECONDS,
      });
      const expected = undefined;

      expect(actual).toEqual(expected);
    });

    test("given: a blocked cookie read just before its lifetime ends, should: read back blocked", async () => {
      const actual = await readStatusAfter({
        createHeaders: createAgeGateBlockedHeaders,
        elapsedSeconds: AGE_GATE_BLOCK_MAX_AGE_SECONDS - 1,
      });
      const expected = "blocked";

      expect(actual).toEqual(expected);
    });

    test("given: a blocked cookie replayed after its lifetime ended, should: return undefined", async () => {
      const actual = await readStatusAfter({
        createHeaders: createAgeGateBlockedHeaders,
        elapsedSeconds: AGE_GATE_BLOCK_MAX_AGE_SECONDS,
      });
      const expected = undefined;

      expect(actual).toEqual(expected);
    });
  });
});
