import { describe, expect, test } from "vitest";

import {
  evaluateDateOfBirth,
  getAgeInYears,
  getTodayIsoDate,
  parseIsoDate,
} from "./age-gate";

const referenceDate = new Date("2026-12-16T12:00:00.000Z");

describe("parseIsoDate()", () => {
  test("given: a valid ISO date string, should: return parsed year, month, and day", () => {
    const actual = parseIsoDate("2000-02-29");
    const expected = { day: 29, month: 2, year: 2000 };

    expect(actual).toEqual(expected);
  });

  for (const invalidValue of [
    "",
    "not-a-date",
    "2020-02-30",
    "2021-02-29",
    "2020-13-01",
    "2020-00-10",
    "1899-12-31",
    "01/15/2000",
  ]) {
    test(`given: invalid date "${invalidValue}", should: return undefined`, () => {
      const actual = parseIsoDate(invalidValue);
      const expected = undefined;

      expect(actual).toEqual(expected);
    });
  }
});

describe("getTodayIsoDate()", () => {
  test("given: a reference UTC date, should: format it as YYYY-MM-DD", () => {
    const actual = getTodayIsoDate(new Date("2026-03-05T23:59:59.000Z"));
    const expected = "2026-03-05";

    expect(actual).toEqual(expected);
  });
});

describe("getAgeInYears()", () => {
  test("given: a birthday earlier in the reference year, should: return the full age", () => {
    const actual = getAgeInYears({
      birthDate: { day: 15, month: 12, year: 2013 },
      referenceDate,
    });
    const expected = 13;

    expect(actual).toEqual(expected);
  });

  test("given: a birthday on the exact reference date, should: count the birthday as reached", () => {
    const actual = getAgeInYears({
      birthDate: { day: 16, month: 12, year: 2013 },
      referenceDate,
    });
    const expected = 13;

    expect(actual).toEqual(expected);
  });

  test("given: a birthday one day after the reference date, should: return one year less", () => {
    const actual = getAgeInYears({
      birthDate: { day: 17, month: 12, year: 2013 },
      referenceDate,
    });
    const expected = 12;

    expect(actual).toEqual(expected);
  });
});

describe("evaluateDateOfBirth()", () => {
  test("given: an adult date of birth, should: return eligible", () => {
    const actual = evaluateDateOfBirth("1995-06-15", referenceDate);
    const expected = { status: "eligible" };

    expect(actual).toEqual(expected);
  });

  test("given: a user turning 13 today, should: return eligible", () => {
    const actual = evaluateDateOfBirth("2013-12-16", referenceDate);
    const expected = { status: "eligible" };

    expect(actual).toEqual(expected);
  });

  test("given: a user turning 13 tomorrow, should: return underage", () => {
    const actual = evaluateDateOfBirth("2013-12-17", referenceDate);
    const expected = { status: "underage" };

    expect(actual).toEqual(expected);
  });

  test("given: a child born on the reference day, should: return underage", () => {
    const actual = evaluateDateOfBirth("2026-12-16", referenceDate);
    const expected = { status: "underage" };

    expect(actual).toEqual(expected);
  });

  test("given: a future date of birth, should: return invalid", () => {
    const actual = evaluateDateOfBirth("2026-12-17", referenceDate);
    const expected = { status: "invalid" };

    expect(actual).toEqual(expected);
  });

  test("given: a non-existent calendar date, should: return invalid", () => {
    const actual = evaluateDateOfBirth("2010-02-31", referenceDate);
    const expected = { status: "invalid" };

    expect(actual).toEqual(expected);
  });
});
