import {
  COUNTRY_DIAL_CODES,
  type CountryDialCodeTemplate,
} from '../data/countryDialCodes.ts';

export type PhoneCountryTemplate = CountryDialCodeTemplate;

export const PHONE_COUNTRY_TEMPLATES: readonly PhoneCountryTemplate[] = COUNTRY_DIAL_CODES;

export const DEFAULT_PHONE_COUNTRY_ISO = 'ET';

export const PHONE_AUTH_ERRORS = {
  REQUIRED: 'Please enter your phone number.',
  INVALID_FORMAT: 'Please enter a valid phone number for the selected country.',
  NO_ACCOUNT: 'No account found with this phone number. Please Sign-Up.',
  DUPLICATE_ACCOUNT: 'An account already exists with this phone number.',
} as const;

export function getPhoneCountryTemplate(iso?: string | null): PhoneCountryTemplate {
  const cleanIso = String(iso ?? '').trim().toUpperCase();
  return (
    PHONE_COUNTRY_TEMPLATES.find((t) => t.iso === cleanIso) ?? PHONE_COUNTRY_TEMPLATES[0]
  );
}

/**
 * Filters and ranks international dial-code entries by country name, ISO code,
 * or dial code (with or without a leading '+').
 * When query is empty, preserves the catalog order (Ethiopia pinned at top, then A–Z).
 */
export function filterPhoneCountries(
  query: string,
  list: readonly PhoneCountryTemplate[] = PHONE_COUNTRY_TEMPLATES,
): PhoneCountryTemplate[] {
  const trimmed = String(query ?? '').trim();
  if (!trimmed) {
    return [...list];
  }

  const lower = trimmed.toLowerCase();
  const codeQuery = lower.replace(/^\+/, '').replace(/\s+/g, '');
  const numericOnly = /^\d+$/.test(codeQuery);

  const scored: { entry: PhoneCountryTemplate; rank: number }[] = [];

  for (const entry of list) {
    const nameLower = entry.name.toLowerCase();
    const isoLower = entry.iso.toLowerCase();
    const dial = entry.dialCode;

    let rank = -1;
    if (isoLower === lower) {
      rank = 0;
    } else if (codeQuery && dial === codeQuery) {
      rank = 1;
    } else if (nameLower.startsWith(lower)) {
      rank = 2;
    } else if (codeQuery && numericOnly && dial.startsWith(codeQuery)) {
      rank = 3;
    } else if (
      nameLower
        .split(/[\s\-()]+/)
        .some((word) => word.length > 0 && word.startsWith(lower))
    ) {
      rank = 4;
    } else if (
      nameLower.includes(lower) ||
      isoLower.includes(lower) ||
      (codeQuery && numericOnly && dial.includes(codeQuery))
    ) {
      rank = 5;
    }

    if (rank !== -1) {
      scored.push({ entry, rank });
    }
  }

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.entry.iso === DEFAULT_PHONE_COUNTRY_ISO) return -1;
    if (b.entry.iso === DEFAULT_PHONE_COUNTRY_ISO) return 1;
    return a.entry.name.localeCompare(b.entry.name, 'en', { sensitivity: 'base' });
  });

  return scored.map((item) => item.entry);
}

/**
 * Extracts national subscriber digits from user input/paste,
 * stripping non-digits, optional pasted country dial code, and optional domestic leading 0.
 */
export function extractSubscriberDigits(
  rawInput: string,
  template: PhoneCountryTemplate,
): string {
  const trimmed = String(rawInput ?? '').trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  // Handle pasted full international number (e.g. +251 911 234 567 or 00251...)
  const hadPlusOrDoubleZero = trimmed.startsWith('+') || trimmed.startsWith('00');
  if (trimmed.startsWith('00') && digits.startsWith(`00${template.dialCode}`)) {
    digits = digits.slice(2 + template.dialCode.length);
  } else if (
    digits.startsWith(template.dialCode) &&
    (hadPlusOrDoubleZero || digits.length > template.maxDigits)
  ) {
    digits = digits.slice(template.dialCode.length);
  }

  // Strip domestic trunk prefix '0' when template expects subscriber digits (e.g. ET 0911... -> 911...)
  if (template.stripLeadingZero && digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }

  return digits.slice(0, template.maxDigits);
}

/**
 * Formats national subscriber digits according to the selected country template.
 */
export function formatSubscriberDigits(
  rawInput: string,
  template: PhoneCountryTemplate,
): string {
  const digits = extractSubscriberDigits(rawInput, template);
  if (!digits) return '';

  const parts: string[] = [];
  let cursor = 0;
  for (let i = 0; i < template.maskGroups.length && cursor < digits.length; i++) {
    const size = template.maskGroups[i];
    parts.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }
  if (cursor < digits.length) {
    parts.push(digits.slice(cursor));
  }

  if (template.parenthesesFirst && parts.length > 0) {
    if (parts.length === 1) {
      return parts[0].length === template.maskGroups[0] ? `(${parts[0]})` : `(${parts[0]}`;
    }
    if (parts.length === 2) {
      return `(${parts[0]}) ${parts[1]}`;
    }
    if (template.hyphenLast && parts.length >= 3) {
      return `(${parts[0]}) ${parts[1]}-${parts.slice(2).join('')}`;
    }
  }

  return parts.join(' ');
}

/**
 * Normalizes a country template + user input to strict E.164 format (+{dialCode}{subscriberDigits})
 * or returns null when the digit length is invalid.
 */
export function normalizeToE164Phone(
  rawInput: string,
  template: PhoneCountryTemplate,
): { ok: true; e164: string; formatted: string } | { ok: false; error: string } {
  const digits = extractSubscriberDigits(rawInput, template);
  if (!digits || digits.length < template.minDigits || digits.length > template.maxDigits) {
    return {
      ok: false,
      error: `Please enter a valid ${template.name} phone number (${
        template.minDigits === template.maxDigits
          ? `${template.minDigits} digits`
          : `${template.minDigits}–${template.maxDigits} digits`
      }).`,
    };
  }
  return {
    ok: true,
    e164: `+${template.dialCode}${digits}`,
    formatted: `+${template.dialCode} ${formatSubscriberDigits(digits, template)}`,
  };
}

/**
 * Validates and canonicalizes an already-formatted E.164 phone string (e.g. from API requests or storage).
 */
export function sanitizeE164Phone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

const PRIMARY_SHARED_DIAL_ISO = new Set([
  'ET',
  'US',
  'GB',
  'RU',
  'AU',
  'FI',
  'MA',
  'NO',
]);

/**
 * Detects a matching country template from an E.164 string if available (for pre-filling Profile or editing).
 */
export function findCountryTemplateForE164(e164: string): PhoneCountryTemplate | null {
  const clean = sanitizeE164Phone(e164);
  if (!clean) return null;
  const bare = clean.slice(1);
  // Sort longest dial code first so +251 / +254 / +1242 match accurately before +1,
  // and prefer primary countries when multiple territories share a short dial code (e.g. +1 -> US, +44 -> GB).
  const sorted = [...PHONE_COUNTRY_TEMPLATES].sort((a, b) => {
    if (b.dialCode.length !== a.dialCode.length) {
      return b.dialCode.length - a.dialCode.length;
    }
    const aPrimary = PRIMARY_SHARED_DIAL_ISO.has(a.iso) ? 1 : 0;
    const bPrimary = PRIMARY_SHARED_DIAL_ISO.has(b.iso) ? 1 : 0;
    return bPrimary - aPrimary;
  });
  return sorted.find((tpl) => bare.startsWith(tpl.dialCode)) ?? null;
}

/**
 * Resolves the initial country ISO and formatted subscriber display digits from a stored E.164 phone number.
 */
export function hydratePhoneFieldFromE164(
  e164?: string | null,
  preferredIso?: string | null,
): { iso: string; digitsDisplay: string; template: PhoneCountryTemplate } {
  const fallbackTemplate = getPhoneCountryTemplate(preferredIso ?? DEFAULT_PHONE_COUNTRY_ISO);
  const clean = sanitizeE164Phone(e164);
  if (!clean) {
    return {
      iso: fallbackTemplate.iso,
      digitsDisplay: '',
      template: fallbackTemplate,
    };
  }
  const bare = clean.slice(1);
  const preferredTemplate = preferredIso ? getPhoneCountryTemplate(preferredIso) : null;
  const matchedTemplate =
    preferredTemplate && bare.startsWith(preferredTemplate.dialCode)
      ? preferredTemplate
      : findCountryTemplateForE164(clean) ?? fallbackTemplate;
  const nationalDigits = bare.startsWith(matchedTemplate.dialCode)
    ? bare.slice(matchedTemplate.dialCode.length)
    : bare;
  return {
    iso: matchedTemplate.iso,
    digitsDisplay: formatSubscriberDigits(nationalDigits, matchedTemplate),
    template: matchedTemplate,
  };
}

/**
 * Normalizes raw phone input into strict E.164 format (+ followed by 8–15 digits).
 * Defaults to Ethiopia (+251) and converts local 09XXXXXXXX / 07XXXXXXXX numbers.
 */
export function normalizePhoneToE164(
  rawPhone: unknown,
  defaultDialCode = '+251',
): string | null {
  if (typeof rawPhone !== 'string') return null;
  let cleaned = rawPhone.trim();
  if (!cleaned) return null;

  cleaned = cleaned.replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  let candidate: string;
  if (cleaned.startsWith('+')) {
    const digitsOnly = cleaned.slice(1).replace(/\D/g, '');
    candidate = `+${digitsOnly}`;
  } else {
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (!digitsOnly) return null;

    const dialDigits = defaultDialCode.replace(/\D/g, '') || '251';

    if (/^0[79]\d{8}$/.test(digitsOnly)) {
      candidate = `+251${digitsOnly.slice(1)}`;
    } else if (dialDigits === '251' && /^[79]\d{8}$/.test(digitsOnly)) {
      candidate = `+251${digitsOnly}`;
    } else if (digitsOnly.startsWith(dialDigits) && digitsOnly.length >= 9 && digitsOnly.length <= 15) {
      candidate = `+${digitsOnly}`;
    } else if (digitsOnly.startsWith('0')) {
      candidate = `+${dialDigits}${digitsOnly.slice(1)}`;
    } else if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      candidate = `+${digitsOnly}`;
    } else {
      return null;
    }
  }

  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

