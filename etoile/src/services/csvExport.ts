import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Category, Transaction } from '@/db/repositories';
import { csvExporter, type Exporter, type ExportRow } from '@/domain/csv';
import { t } from '@/i18n';

/**
 * Writes transactions to a CSV file in the cache folder and opens the share sheet (SPEC §14.5).
 * The file content comes from the pure, tested exporter; nothing is logged.
 */
export async function shareTransactionsCsv(
  rows: readonly Transaction[],
  categories: ReadonlyMap<string, Category>,
  now: Date,
  exporter: Exporter = csvExporter,
): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const data: ExportRow[] = rows.map((r) => ({
    occurredOn: r.occurredOn,
    kind: r.kind,
    amountMinor: r.amountMinor,
    currency: r.currency,
    category: r.categoryId ? (categories.get(r.categoryId)?.name ?? '') : '',
    description: r.description ?? '',
    paymentMethod: r.paymentMethod ?? '',
  }));
  const headers = [
    t('finance.csv.date'),
    t('finance.csv.type'),
    t('finance.csv.amount'),
    t('finance.csv.currency'),
    t('finance.csv.category'),
    t('finance.csv.description'),
    t('finance.csv.payment'),
  ];
  const stamp = now.toISOString().slice(0, 10);
  const file = new File(Paths.cache, `etoile-transactions-${stamp}.${exporter.extension}`);
  file.create({ overwrite: true });
  await file.write(exporter.build(data, headers));
  await Sharing.shareAsync(file.uri, {
    mimeType: exporter.mimeType,
    dialogTitle: t('finance.exportCsv'),
    UTI: 'public.comma-separated-values-text',
  });
  return true;
}
