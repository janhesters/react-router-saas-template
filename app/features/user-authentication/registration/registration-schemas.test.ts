import { describe, expect, test } from "vitest";

import { dateOfBirthSchema, registerFormSchema } from "./registration-schemas";

const getIssueMessages = (value: unknown) => {
  const result = dateOfBirthSchema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map(({ message }) => message);
};

describe("dateOfBirthSchema", () => {
  test("given: an empty date of birth as the browser submits it, should: report only that the date is required", () => {
    const actual = getIssueMessages("");
    const expected = ["userAuthentication:register.errors.dateOfBirthRequired"];

    expect(actual).toEqual(expected);
  });

  test("given: an impossible date of birth, should: report only that the date is invalid", () => {
    const actual = getIssueMessages("2010-02-30");
    const expected = ["userAuthentication:register.errors.invalidDateOfBirth"];

    expect(actual).toEqual(expected);
  });
});

describe("registerFormSchema", () => {
  test("given: an empty date of birth and an invalid email, should: report both fields", () => {
    const result = registerFormSchema.safeParse({
      dateOfBirth: "",
      email: "invalid@email",
      intent: "registerWithEmail",
    });

    const actual = result.success
      ? []
      : result.error.issues.map(({ message, path }) => ({ message, path }));
    const expected = [
      {
        message: "userAuthentication:register.errors.dateOfBirthRequired",
        path: ["dateOfBirth"],
      },
      {
        message: "userAuthentication:register.errors.invalidEmail",
        path: ["email"],
      },
    ];

    expect(actual).toEqual(expected);
  });
});
