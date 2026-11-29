import { useState } from 'react';
import { Linking } from 'react-native';

import { Dialog, Select, Switch, TimeField, useToast } from '@/components/ui';
import { features } from '@/config/env';
import { REMINDER_OFFSETS } from '@/domain/notifications';
import { t } from '@/i18n';
import { useDatabase } from '@/db/DatabaseProvider';
import { backgroundWorkAsked, batteryRestricted, requestUnrestricted } from '@/services/battery';
import { permissionGranted, requestPermission } from '@/services/notifications';

/** The battery hint is shown at most once per app run, so setting several reminders does not nag. */
let batteryHintShown = false;

/**
 * Asks for notification permission the first time the user sets a reminder (SPEC §16): a short
 * explanation first, then the system prompt (Android 13+). If it was refused before, offers the
 * system settings instead of failing silently.
 */
export function useReminderPermission() {
  const toast = useToast();
  const { db } = useDatabase();
  const [explain, setExplain] = useState(false);

  // Samsung and others freeze battery-optimised apps and their alarms (D-045): say so once.
  // The first time, the app opens the system prompt by itself after the reminder is saved
  // (NotificationsBridge, D-049); afterwards a short hint with the same action.
  const batteryHint = async () => {
    if (!backgroundWorkAsked(db)) return;
    if (batteryHintShown || !(await batteryRestricted())) return;
    batteryHintShown = true;
    toast({
      message: t('notifications.batteryToast'),
      actionLabel: t('notifications.batteryAction'),
      onAction: () => void requestUnrestricted(),
      durationMs: 8000,
    });
  };

  const ensure = async () => {
    if (await permissionGranted()) {
      await batteryHint();
      return;
    }
    setExplain(true);
  };

  const dialog = (
    <Dialog
      open={explain}
      title={t('notifications.permissionTitle')}
      message={t('notifications.permissionBody')}
      onClose={() => setExplain(false)}
      primaryAction={{
        label: t('notifications.permissionAllow'),
        onPress: async () => {
          setExplain(false);
          const ok = await requestPermission();
          if (ok) await batteryHint();
          if (!ok) {
            toast({
              message: t('notifications.permissionDenied'),
              actionLabel: t('notifications.openSettings'),
              onAction: () => Linking.openSettings(),
            });
          }
        },
      }}
      secondaryLabel={t('common.notNow')}
      testID="reminder-permission"
    />
  );
  return { ensure, dialog };
}

export function offsetLabel(minutes: number): string {
  if (minutes === 0) return t('notifications.atStart');
  if (minutes % 1440 === 0) return t('notifications.daysBefore', { count: minutes / 1440 });
  if (minutes % 60 === 0) return t('notifications.hoursBefore', { count: minutes / 60 });
  return t('notifications.minutesBefore', { count: minutes });
}

/** "Reminder" row for events and timed tasks: none, at start, or minutes / hours / a day before. */
export function ReminderSelect({
  value,
  onChange,
  testID,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  testID?: string;
}) {
  const { ensure, dialog } = useReminderPermission();
  if (!features.notifications) return null;
  return (
    <>
      <Select<string>
        label={t('notifications.reminder')}
        value={value === null ? 'none' : String(value)}
        options={[
          { value: 'none', label: t('notifications.noReminder') },
          ...REMINDER_OFFSETS.map((m) => ({ value: String(m), label: offsetLabel(m) })),
        ]}
        onChange={(v) => {
          const next = v === 'none' ? null : Number(v);
          onChange(next);
          if (next !== null) void ensure();
        }}
        testID={testID}
      />
      {dialog}
    </>
  );
}

const fromHhmm = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toHhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Habit reminder: a switch and, when on, the time of day. */
export function ReminderTimeField({
  value,
  onChange,
  testID,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  testID?: string;
}) {
  const { ensure, dialog } = useReminderPermission();
  if (!features.notifications) return null;
  return (
    <>
      <Switch
        label={t('notifications.remindMe')}
        value={value !== null}
        onValueChange={(on) => {
          onChange(on ? (value ?? '20:00') : null);
          if (on) void ensure();
        }}
        testID={testID}
      />
      {value !== null ? (
        <TimeField
          label={t('notifications.time')}
          value={fromHhmm(value)}
          onChange={(d) => onChange(toHhmm(d))}
          testID={testID ? `${testID}-time` : undefined}
        />
      ) : null}
      {dialog}
    </>
  );
}
