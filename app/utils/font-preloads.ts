const INTER_FONT_FILES = [
  "Inter-Regular.woff2",
  "Inter-Medium.woff2",
  "Inter-Bold.woff2",
] as const;

/**
 * Preloads the Inter weights the sign-in and onboarding screens show, so the
 * first painted frame already uses Inter instead of swapping from the
 * fallback font a frame later.
 */
export const interFontPreloads = INTER_FONT_FILES.map((file) => ({
  as: "font",
  crossOrigin: "anonymous" as const,
  href: `/fonts/inter/${file}`,
  rel: "preload",
  type: "font/woff2",
}));
