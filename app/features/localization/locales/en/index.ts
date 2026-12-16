import type { ResourceLanguage } from "i18next";

import billing from "./billing";
import colorScheme from "./color-scheme";
import dragAndDrop from "./drag-and-drop";
import landing from "./landing";
import legal from "./legal";
import notifications from "./notifications";
import onboarding from "./onboarding";
import organizations from "./organizations";
import settings from "./settings";
import translation from "./translation";
import userAuthentication from "./user-authentication";

export default {
  billing,
  colorScheme,
  dragAndDrop,
  landing,
  legal,
  notifications,
  onboarding,
  organizations,
  settings,
  translation,
  userAuthentication,
} satisfies ResourceLanguage;
