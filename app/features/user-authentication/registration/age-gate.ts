import { MINIMUM_SIGNUP_AGE } from "./registration-constants";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_BIRTH_YEAR = 1900;

export type CalendarDate = {
  day: number;
  month: number;
  year: number;
};

export type AgeGateEvaluation =
  | { status: "eligible" }
  | { status: "invalid" }
  | { status: "underage" };

/**
 * Parses a strict ISO calendar date (`YYYY-MM-DD`) and rejects impossible
 * dates such as `2020-02-30` or `2020-13-01`.
 *
 * @param value - Raw date string submitted by the user.
 * @returns The validated calendar date parts, or `undefined` if invalid.
 */
export function parseIsoDate(value: string): CalendarDate | undefined {
  const match = ISO_DATE_PATTERN.exec(value.trim());

  if (!match) {
    return undefined;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_BIRTH_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }

  return { day, month, year };
}

/**
 * Formats a `Date` as a UTC `YYYY-MM-DD` string for `<input type="date" max>`.
 *
 * @param referenceDate - Reference date (defaults to now).
 * @returns An ISO calendar date string (`YYYY-MM-DD`).
 */
export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  const year = String(referenceDate.getUTCFullYear()).padStart(4, "0");
  const month = String(referenceDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(referenceDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calculates whole years elapsed between a birth calendar date and a UTC
 * reference date.
 *
 * @param birthDate - Validated calendar date of birth.
 * @param referenceDate - Date to compute age against (defaults to now).
 * @returns Whole-year age (negative when `birthDate` is in the future).
 */
export function getAgeInYears({
  birthDate,
  referenceDate = new Date(),
}: {
  birthDate: CalendarDate;
  referenceDate?: Date;
}): number {
  const referenceYear = referenceDate.getUTCFullYear();
  const referenceMonth = referenceDate.getUTCMonth() + 1;
  const referenceDay = referenceDate.getUTCDate();

  const hasHadBirthdayThisYear =
    referenceMonth > birthDate.month ||
    (referenceMonth === birthDate.month && referenceDay >= birthDate.day);

  return referenceYear - birthDate.year - (hasHadBirthdayThisYear ? 0 : 1);
}

/**
 * Evaluates a submitted date of birth against the COPPA minimum signup age
 * without disclosing the threshold in validation rules.
 *
 * @param value - Raw `YYYY-MM-DD` date of birth string.
 * @param referenceDate - Date to evaluate against (defaults to now).
 * @returns `"eligible"`, `"underage"`, or `"invalid"`.
 */
export function evaluateDateOfBirth(
  value: string,
  referenceDate: Date = new Date(),
): AgeGateEvaluation {
  const birthDate = parseIsoDate(value);

  if (!birthDate) {
    return { status: "invalid" };
  }

  const birthUtc = Date.UTC(birthDate.year, birthDate.month - 1, birthDate.day);
  const referenceUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );

  if (birthUtc > referenceUtc) {
    return { status: "invalid" };
  }

  const age = getAgeInYears({ birthDate, referenceDate });

  if (age < MINIMUM_SIGNUP_AGE) {
    return { status: "underage" };
  }

  return { status: "eligible" };
}
