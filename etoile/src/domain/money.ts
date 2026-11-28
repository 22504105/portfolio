/**
 * Money (SPEC §5.6): amounts are positive integers in minor units plus an ISO 4217 code; the number
 * of minor digits comes from this table, never "always 2". One utility parses and formats.
 */
export const CURRENCIES = {
  EUR: 2,
  USD: 2,
  GBP: 2,
  RUB: 2,
  BYN: 2,
  TRY: 2,
  PLN: 2,
  UAH: 2,
  KZT: 2,
  GEL: 2,
  CHF: 2,
  CZK: 2,
  JPY: 0,
  KRW: 0,
} as const;
export type CurrencyCode = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

/** Largest amount accepted, in minor units (well inside Number.MAX_SAFE_INTEGER). */
export const MAX_MINOR = 999_999_999_999;

export function isCurrencyCode(code: string): code is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

/** Minor-unit digits; unknown codes are treated as 2 (the ISO default for most currencies). */
export function minorDigits(currency: string): number {
  return isCurrencyCode(currency) ? CURRENCIES[currency] : 2;
}

/**
 * Parses what the user typed into minor units. Accepts one decimal separator ("." or ","), spaces
 * as thousands separators and at most the currency's minor digits. Anything ambiguous or invalid
 * ("1,234.50", "12.345" for EUR, "1.5" for JPY, "-3", "0", letters) returns null — never a guess.
 */
export function parseAmount(text: string, currency: string): number | null {
  const digits = minorDigits(currency);
  const cleaned = text.replace(/[\s  ]/g, '');
  if (!/^\d+([.,]\d+)?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split(/[.,]/);
  if (fraction.length > digits) return null;
  if (whole.length > 13) return null;
  const minor = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, '0') || '0');
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_MINOR) return null;
  return minor;
}

/** "1840" EUR → "18.40"; JPY 500 → "500". Plain decimal string for CSV and inputs. */
export function toDecimalString(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  const negative = minor < 0;
  const abs = Math.abs(Math.trunc(minor));
  if (digits === 0) return `${negative ? '-' : ''}${abs}`;
  const s = String(abs).padStart(digits + 1, '0');
  return `${negative ? '-' : ''}${s.slice(0, -digits)}.${s.slice(-digits)}`;
}

/**
 * Display string via Intl.NumberFormat ("€18.40", "18,40 €", "¥500"). `sign: 'always'` prefixes
 * "+" for positive values (income, net). Falls back to "18.40 EUR" if the engine lacks the currency.
 */
export function formatMoney(
  minor: number,
  currency: string,
  locale: string,
  options: { sign?: 'auto' | 'always'; compact?: boolean } = {},
): string {
  const digits = minorDigits(currency);
  const value = minor / 10 ** digits;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: options.compact ? 0 : digits,
      maximumFractionDigits: options.compact ? 0 : digits,
      signDisplay: options.sign === 'always' ? 'exceptZero' : 'auto',
    }).format(value);
  } catch {
    const sign = options.sign === 'always' && minor > 0 ? '+' : '';
    return `${sign}${toDecimalString(minor, currency)} ${currency}`;
  }
}

/** Shown instead of amounts when "hide amounts" is on (SPEC §10). */
export const HIDDEN_AMOUNT = '•••';
