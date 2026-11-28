import { toDecimalString } from './money';

/**
 * CSV export of transactions (SPEC §14.5): UTF-8 with a BOM so Excel opens Cyrillic correctly,
 * amounts as plain decimal strings in the currency's minor digits, one currency column, CRLF line
 * ends (RFC 4180). The exporter is a small interface so other formats can be added later.
 */
export const UTF8_BOM = '﻿';

export type ExportRow = {
  occurredOn: string;
  kind: 'income' | 'expense';
  amountMinor: number;
  currency: string;
  category: string;
  description: string;
  paymentMethod: string;
};

export type Exporter = {
  extension: string;
  mimeType: string;
  build(rows: readonly ExportRow[], headers: readonly string[]): string;
};

/** Quotes a field when it contains a delimiter, quote or line break; doubles inner quotes. */
export function csvField(value: string): string {
  // A leading =, +, - or @ makes spreadsheets run the cell as a formula: neutralise it.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const csvExporter: Exporter = {
  extension: 'csv',
  mimeType: 'text/csv',
  build(rows, headers) {
    const lines = [headers.map(csvField).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.occurredOn,
          r.kind,
          toDecimalString(r.amountMinor, r.currency),
          r.currency,
          r.category,
          r.description,
          r.paymentMethod,
        ]
          .map(csvField)
          .join(','),
      );
    }
    return UTF8_BOM + lines.join('\r\n') + '\r\n';
  },
};
