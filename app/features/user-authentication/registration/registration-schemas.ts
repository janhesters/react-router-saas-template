import * as z from "zod";

import { evaluateDateOfBirth } from "./age-gate";
import { registerIntents } from "./registration-constants";

z.config({ jitless: true });

const emailSchema = z.email({
  message: "userAuthentication:register.errors.invalidEmail",
});

export const dateOfBirthSchema = z
  .string({
    message: "userAuthentication:register.errors.dateOfBirthRequired",
  })
  .trim()
  .min(1, {
    message: "userAuthentication:register.errors.dateOfBirthRequired",
  })
  .refine(
    (value) =>
      value.length === 0 || evaluateDateOfBirth(value).status !== "invalid",
    { message: "userAuthentication:register.errors.invalidDateOfBirth" },
  );

export const registerWithEmailSchema = z.object({
  dateOfBirth: dateOfBirthSchema,
  email: emailSchema,
  intent: z.literal(registerIntents.registerWithEmail),
});

export const registerWithGoogleSchema = z.object({
  dateOfBirth: dateOfBirthSchema,
  intent: z.literal(registerIntents.registerWithGoogle),
});

export const registerFormSchema = z
  .object({
    dateOfBirth: dateOfBirthSchema,
    email: z.string().optional(),
    intent: z
      .enum([
        registerIntents.registerWithEmail,
        registerIntents.registerWithGoogle,
      ])
      .optional(),
  })
  .superRefine((data, context) => {
    if (data.intent === registerIntents.registerWithGoogle) {
      return;
    }

    const email = data.email ?? "";
    const shouldValidateEmail =
      data.intent === registerIntents.registerWithEmail ||
      email.trim().length > 0;

    if (shouldValidateEmail && !emailSchema.safeParse(email).success) {
      context.addIssue({
        code: "custom",
        message: "userAuthentication:register.errors.invalidEmail",
        path: ["email"],
      });
    }
  });
