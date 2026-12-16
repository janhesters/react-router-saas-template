export function getBillingTermsUrl(): string | null {
  const value = process.env.BILLING_TERMS_URL?.trim();
  if (
    !value ||
    !/^https:\/\/[^\s/\\@]+(?:[/?#]|$)/i.test(value) ||
    /[\s\\]/.test(value)
  )
    return null;

  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
