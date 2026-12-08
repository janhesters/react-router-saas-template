import { RouterContextProvider } from "react-router";
import { describe, expect, test } from "vitest";

import {
  getInstance,
  getLocale,
  i18nextMiddleware,
  localeCookie,
} from "./i18next-middleware.server";

const cookieHeaderFor = async (locale: string) => {
  const [nameAndValue = ""] = (await localeCookie.serialize(locale)).split(";");
  return nameAndValue;
};

async function runMiddleware({
  acceptLanguage,
  cookieLocale,
  path = "/login",
}: {
  acceptLanguage?: string;
  cookieLocale?: string;
  path?: string;
}) {
  const headers = new Headers();
  if (acceptLanguage) headers.set("Accept-Language", acceptLanguage);
  if (cookieLocale) headers.set("Cookie", await cookieHeaderFor(cookieLocale));
  const request = new Request(`http://localhost:3000${path}`, { headers });
  const context = new RouterContextProvider();

  await i18nextMiddleware(
    {
      context,
      params: {},
      pattern: path,
      request,
      url: new URL(request.url),
    },
    () => Promise.resolve(new Response(null, { status: 200 })),
  );

  const i18n = getInstance(context);
  return {
    i18n,
    locale: getLocale(context),
    loginTitle: i18n.t("login.title", { ns: "userAuthentication" }),
  };
}

describe("i18nextMiddleware()", () => {
  test("given: a German browser preference, should: detect German and render German text", async () => {
    const actual = await runMiddleware({
      acceptLanguage: "de-DE,de;q=0.9,en;q=0.8",
    });

    expect(actual.locale).toEqual("de");
    expect(actual.i18n.language).toEqual("de");
    expect(actual.loginTitle).toEqual("Willkommen zurück");
  });

  test("given: an English browser preference, should: detect English and render English text", async () => {
    const actual = await runMiddleware({ acceptLanguage: "en-US,en;q=0.9" });

    expect(actual.locale).toEqual("en");
    expect(actual.i18n.language).toEqual("en");
    expect(actual.loginTitle).toEqual("Welcome back");
  });

  test("given: only an unsupported browser language, should: fall back to English", async () => {
    const actual = await runMiddleware({ acceptLanguage: "fr-FR,fr;q=0.9" });

    expect(actual.locale).toEqual("en");
    expect(actual.loginTitle).toEqual("Welcome back");
  });

  test("given: no language information at all, should: fall back to English", async () => {
    const actual = await runMiddleware({});

    expect(actual.locale).toEqual("en");
    expect(actual.loginTitle).toEqual("Welcome back");
  });

  test("given: a saved German cookie and an English browser preference, should: prefer the cookie", async () => {
    const actual = await runMiddleware({
      acceptLanguage: "en-US,en;q=0.9",
      cookieLocale: "de",
    });

    expect(actual.locale).toEqual("de");
    expect(actual.loginTitle).toEqual("Willkommen zurück");
  });

  test("given: a saved unsupported cookie and a German browser preference, should: use the browser preference", async () => {
    const actual = await runMiddleware({
      acceptLanguage: "de-DE,de;q=0.9",
      cookieLocale: "fr",
    });

    expect(actual.locale).toEqual("de");
    expect(actual.loginTitle).toEqual("Willkommen zurück");
  });

  test("given: a lng search param and a saved cookie, should: prefer the search param", async () => {
    const actual = await runMiddleware({
      cookieLocale: "de",
      path: "/login?lng=en",
    });

    expect(actual.locale).toEqual("en");
    expect(actual.loginTitle).toEqual("Welcome back");
  });

  test("given: two requests with different languages, should: keep each request's translations separate", async () => {
    const [german, english] = await Promise.all([
      runMiddleware({ acceptLanguage: "de" }),
      runMiddleware({ acceptLanguage: "en" }),
    ]);

    expect(german.i18n).not.toBe(english.i18n);
    expect(german.loginTitle).toEqual("Willkommen zurück");
    expect(english.loginTitle).toEqual("Welcome back");
  });

  test("given: an interpolated value with markup characters, should: insert it unescaped for React to escape", async () => {
    const { i18n } = await runMiddleware({ acceptLanguage: "en" });

    const actual = i18n.t("login.form.joinOrganization", {
      ns: "userAuthentication",
      organizationName: "Tom & Jerry's <Co>/1",
    });

    expect(actual).toEqual("Log in to join Tom & Jerry's <Co>/1");
  });

  test("given: a German request, should: switch languages on the same instance", async () => {
    const { i18n } = await runMiddleware({ acceptLanguage: "de" });

    await i18n.changeLanguage("en");

    expect(i18n.language).toEqual("en");
    expect(i18n.t("login.title", { ns: "userAuthentication" })).toEqual(
      "Welcome back",
    );
  });
});
