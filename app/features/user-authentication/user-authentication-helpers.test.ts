import { describe, expect, test } from "vitest";

import {
  getIsAgeGateBlocked,
  getIsAwaitingEmailConfirmation,
  getIsOAuthOnlySignup,
} from "./user-authentication-helpers";

describe("getIsAgeGateBlocked()", () => {
  test("given: an object with isAgeGateBlocked true, should: return true", () => {
    const actual = getIsAgeGateBlocked({ isAgeGateBlocked: true });
    const expected = true;

    expect(actual).toEqual(expected);
  });

  test("given: an object without isAgeGateBlocked or non-true value, should: return false", () => {
    expect(getIsAgeGateBlocked({ isAgeGateBlocked: false })).toEqual(false);
    expect(getIsAgeGateBlocked({})).toEqual(false);
    expect(getIsAgeGateBlocked(null)).toEqual(false);
    expect(getIsAgeGateBlocked(undefined)).toEqual(false);
  });
});

describe("getIsAwaitingEmailConfirmation()", () => {
  test("given: a valid AuthOtpResponse data with email, should: return true", () => {
    const data = { email: "test@example.com", session: null, user: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = true;

    expect(actual).toEqual(expected);
  });

  test("given: an object missing session property, should: return false", () => {
    const data = { email: "test@example.com", user: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: an object missing user property, should: return false", () => {
    const data = { email: "test@example.com", session: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: an object missing email property, should: return false", () => {
    const data = { session: null, user: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: an object with non-null session, should: return false", () => {
    const data = { email: "test@example.com", session: {}, user: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: an object with non-null user, should: return false", () => {
    const data = {
      email: "test@example.com",
      session: null,
      user: {},
    };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: an object with non-string email, should: return false", () => {
    const data = { email: 123, session: null, user: null };

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: null, should: return false", () => {
    const data = null;

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: undefined, should: return false", () => {
    const data = undefined;

    const actual = getIsAwaitingEmailConfirmation(data);
    const expected = false;

    expect(actual).toEqual(expected);
  });
});

describe("getIsOAuthOnlySignup()", () => {
  test("given: a user whose only identity is Google, should: return true", () => {
    const actual = getIsOAuthOnlySignup({
      identities: [{ provider: "google" }],
    });
    const expected = true;

    expect(actual).toEqual(expected);
  });

  test("given: a user who also has an email identity from an earlier email signup, should: return false", () => {
    const actual = getIsOAuthOnlySignup({
      identities: [{ provider: "email" }, { provider: "google" }],
    });
    const expected = false;

    expect(actual).toEqual(expected);
  });

  test("given: a user without identity data, should: return false", () => {
    expect(getIsOAuthOnlySignup({ identities: undefined })).toEqual(false);
    expect(getIsOAuthOnlySignup({ identities: [] })).toEqual(false);
  });
});
