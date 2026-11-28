import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import {
  backupFileName,
  exportBackup,
  restoreBackup,
  validateBackup,
  type ValidationResult,
} from './backup';
import type { AppDb } from '@/db/types';

/**
 * Device side of backups (SPEC §18 "Data"): files live in the app's documents folder
 * (`backups/`), sharing goes through the system share sheet, restore reads a file the user picks.
 * The backup content itself is built and checked by `./backup` (pure, tested).
 */

function backupsDir(): Directory {
  const dir = new Directory(Paths.document, 'backups');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Writes a full backup of the current data to the device and returns the file. */
export async function saveBackupFile(
  db: AppDb,
  appVersion: string,
  prefix?: string,
): Promise<File> {
  const now = new Date();
  const backup = exportBackup(db, appVersion, now.toISOString());
  const file = new File(backupsDir(), backupFileName(now, prefix));
  file.create({ overwrite: true });
  await file.write(JSON.stringify(backup));
  return file;
}

export async function shareFile(file: File, dialogTitle: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle,
    UTI: 'public.json',
  });
  return true;
}

/** Lets the user pick a backup file and validates it; null if the picker was cancelled. */
export async function pickBackup(): Promise<ValidationResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const text = await new File(result.assets[0].uri).text();
  return validateBackup(text);
}

/**
 * Restore with a safety copy: the current data is saved to `backups/` first (so a mistaken restore
 * can be undone by restoring that file), then the backup replaces everything in one transaction.
 * Returns the safety copy so the screen can offer to share it.
 */
export async function restoreWithSafetyCopy(
  db: AppDb,
  validated: Extract<ValidationResult, { ok: true }>,
  userId: string,
  appVersion: string,
): Promise<File> {
  const safety = await saveBackupFile(db, appVersion, 'etoile-before-restore');
  restoreBackup(db, validated.backup, userId);
  return safety;
}
