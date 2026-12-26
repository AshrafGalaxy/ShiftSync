const DOMAIN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export const PUBLIC_FREE_MAIL_DOMAINS = new Set<string>([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "zoho.com",
  "yandex.com",
  "mail.com",
  "gmx.com",
]);

export function normalizeDomain(raw: string): string | null {
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  cleaned = cleaned.replace(/^https?:\/\//, "").replace(/^@+/, "");
  cleaned = cleaned.split("/")[0]?.split("?")[0]?.split("#")[0]?.trim() ?? "";
  cleaned = cleaned.replace(/\.+$/, "");

  if (cleaned.length > 253 || !DOMAIN_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function extractEmailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return null;
  return normalizeDomain(trimmed.slice(atIndex + 1));
}

export function isPublicFreeMailDomain(domain: string): boolean {
  const normalized = normalizeDomain(domain);
  return normalized ? PUBLIC_FREE_MAIL_DOMAINS.has(normalized) : false;
}

export function validateAllowedDomainInput(
  raw: string,
  options: { readonly allowFreeMail?: boolean } = {}
): { ok: true; domain: string } | { ok: false; error: string } {
  const domain = normalizeDomain(raw);
  if (!domain) {
    return { ok: false, error: "Enter a valid institutional domain (e.g. college.edu)." };
  }
  if (!options.allowFreeMail && PUBLIC_FREE_MAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      error: `Public email domain "${domain}" cannot be used for domain-verified sign-in.`,
    };
  }
  return { ok: true, domain };
}
