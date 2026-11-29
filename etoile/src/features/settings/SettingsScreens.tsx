import Constants from 'expo-constants';
import { router } from 'expo-router';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Folder,
  Globe,
  Info,
  Lock,
  Palette,
  type LucideIcon,
} from 'lucide-react-native';
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import {
  Button,
  Dialog,
  IconButton,
  ListRow,
  SectionHeader,
  Select,
  Switch,
  Text,
  TextField,
  TimeField,
  useToast,
} from '@/components/ui';
import { COMMON_TIME_ZONES, systemTimeZone } from '@/config/timezone';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import { useRepoQuery } from '@/db/useRepoQuery';
import { moveSection, resolveLayout, type DashboardSection } from '@/domain/dashboard';
import { LOCK_TIMEOUTS } from '@/domain/lock';
import { CURRENCY_CODES } from '@/domain/money';
import {
  NOTIFICATION_CATEGORIES,
  REMINDER_OFFSETS,
  type NotificationCategory,
} from '@/domain/notifications';
import { AccountSection } from '@/features/account/AccountSection';
import { weekdayName } from '@/features/calendar/dateFormat';
import { useLock } from '@/features/lock/LockProvider';
import { offsetLabel, useReminderPermission } from '@/features/notifications/ReminderField';
import { t } from '@/i18n';
import { requestUnrestricted, useBatteryRestricted } from '@/services/battery';
import type { ThemePreference } from '@/stores/ui';
import { makeStyles, useTheme } from '@/theme';

// Development builds only (SPEC 19.4); the require is removed from the release bundle.
const DemoDataSection: (() => React.ReactElement) | null =
  __DEV__ || process.env.EXPO_PUBLIC_APP_ENV === 'development'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/features/dev/DemoDataSection').DemoDataSection
    : null;

const fromHhmm = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toHhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function Icon({ icon }: { icon: LucideIcon }) {
  const theme = useTheme();
  return createElement(icon, { size: theme.iconSize.md, color: theme.colors.text });
}

/** Profile and settings (SPEC §18, approved design 26-profile). */
export function ProfileScreen() {
  const styles = useStyles();
  const repos = useRepositories();
  const profile = useRepoQuery(['profiles'], (r) => r.profiles.getOrCreate(), []);
  const [name, setName] = useState<string | null>(null);
  const version = Constants.expoConfig?.version ?? '';
  const rows: { title: string; icon: LucideIcon; href: string; testID: string }[] = [
    {
      title: t('settings.appearance'),
      icon: Palette,
      href: '/settings/appearance',
      testID: 'profile-appearance',
    },
    {
      title: t('settings.language'),
      icon: Globe,
      href: '/settings/language',
      testID: 'profile-language',
    },
    {
      title: t('settings.planning'),
      icon: CalendarDays,
      href: '/settings/planning',
      testID: 'profile-planning',
    },
    {
      title: t('settings.notifications'),
      icon: Bell,
      href: '/settings/notifications',
      testID: 'profile-notifications',
    },
    {
      title: t('settings.privacy'),
      icon: Lock,
      href: '/settings/privacy',
      testID: 'profile-privacy',
    },
    { title: t('data.title'), icon: Folder, href: '/settings/data', testID: 'profile-data' },
    { title: t('settings.about'), icon: Info, href: '/settings/about', testID: 'profile-about' },
  ];
  // The name saves itself: shortly after typing stops, on blur / Done, and when leaving the
  // screen (Back does not always blur the field first).
  const pendingName = useRef<string | null>(null);
  const saveName = useCallback(
    (value: string | null) => {
      if (value === null) return;
      const trimmed = value.trim().slice(0, 80);
      const current = repos.profiles.getOrCreate().displayName;
      if (trimmed !== current) repos.profiles.update({ displayName: trimmed });
    },
    [repos],
  );
  useEffect(() => {
    pendingName.current = name;
    if (name === null) return;
    const id = setTimeout(() => saveName(name), 600);
    return () => clearTimeout(id);
  }, [name, saveName]);
  useEffect(() => () => saveName(pendingName.current), [saveName]);
  const commitName = () => {
    saveName(name);
    setName(null);
  };
  return (
    <Screen header={<TopBar />} testID="screen-profile">
      <View style={styles.head}>
        <Text variant="display" align="center" accessibilityRole="header">
          {profile?.displayName || t('settings.you')}
        </Text>
        <TextField
          label={t('settings.name')}
          value={name ?? profile?.displayName ?? ''}
          onChangeText={setName}
          onBlur={commitName}
          onSubmitEditing={commitName}
          returnKeyType="done"
          maxLength={80}
          testID="profile-name"
        />
      </View>
      <AccountSection />
      <View style={styles.group}>
        {rows.map((r) => (
          <ListRow
            key={r.href}
            title={r.title}
            leading={<Icon icon={r.icon} />}
            showChevron
            onPress={() => router.push(r.href as never)}
            testID={r.testID}
          />
        ))}
      </View>
      {DemoDataSection ? <DemoDataSection /> : null}
      <Text variant="caption" color="textSecondary" align="center" testID="profile-version">
        {t('screens.profile.version', { version })}
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

/** Appearance (approved design 26-appearance): theme and Today's sections (show / hide / order). */
export function AppearanceScreen() {
  const styles = useStyles();
  const repos = useRepositories();
  const prefs = usePreferences();
  if (!prefs) return null;
  const layout = resolveLayout(prefs.dashboardLayout);
  const save = (next: { section: string; hidden: boolean }[]) =>
    repos.preferences.update({ dashboardLayout: next });
  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-appearance">
      <Text variant="display" accessibilityRole="header">
        {t('settings.appearance')}
      </Text>
      <Select<ThemePreference>
        label={t('screens.profile.theme')}
        value={prefs.theme as ThemePreference}
        onChange={(value) => repos.preferences.update({ theme: value })}
        options={[
          { value: 'system', label: t('screens.profile.themeSystem') },
          { value: 'light', label: t('screens.profile.themeLight') },
          { value: 'dark', label: t('screens.profile.themeDark') },
        ]}
        testID="appearance-theme"
      />
      <View style={styles.group}>
        <SectionHeader title={t('settings.todaySections')} />
        <Text variant="caption" color="textSecondary">
          {t('settings.todaySectionsHint')}
        </Text>
        {layout.map((item, i) => (
          <View key={item.section} style={styles.row}>
            <View style={styles.flex}>
              <Switch
                label={t(`settings.sections.${item.section as DashboardSection}`)}
                value={!item.hidden}
                onValueChange={(on) =>
                  save(layout.map((l) => (l.section === item.section ? { ...l, hidden: !on } : l)))
                }
                testID={`section-${item.section}`}
              />
            </View>
            <IconButton
              icon={ChevronUp}
              accessibilityLabel={t('settings.moveUp', {
                name: t(`settings.sections.${item.section as DashboardSection}`),
              })}
              onPress={() => save(moveSection(layout, item.section, -1))}
              disabled={i === 0}
            />
            <IconButton
              icon={ChevronDown}
              accessibilityLabel={t('settings.moveDown', {
                name: t(`settings.sections.${item.section as DashboardSection}`),
              })}
              onPress={() => save(moveSection(layout, item.section, 1))}
              disabled={i === layout.length - 1}
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

/** Language & region (approved design 26-language-region). */
export function LanguageRegionScreen() {
  const repos = useRepositories();
  const prefs = usePreferences();
  if (!prefs) return null;
  const device = systemTimeZone();
  const zones = [
    ...new Set([
      device,
      ...COMMON_TIME_ZONES,
      ...(prefs.fixedTimezone ? [prefs.fixedTimezone] : []),
    ]),
  ];
  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-language">
      <Text variant="display" accessibilityRole="header">
        {t('settings.language')}
      </Text>
      <Select<'system' | 'en' | 'ru'>
        label={t('screens.profile.language')}
        value={(prefs.language as 'en' | 'ru' | null) ?? 'system'}
        onChange={(v) => repos.preferences.update({ language: v === 'system' ? null : v })}
        options={[
          { value: 'system', label: t('screens.profile.languageSystem') },
          { value: 'en', label: t('screens.profile.languageEn') },
          { value: 'ru', label: t('screens.profile.languageRu') },
        ]}
        testID="settings-language"
      />
      <Select<string>
        label={t('finance.currency')}
        value={prefs.currency}
        onChange={(v) => repos.preferences.update({ currency: v })}
        options={CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
        testID="settings-currency"
      />
      <Select<'24h' | '12h'>
        label={t('settings.timeFormat')}
        value={prefs.timeFormat as '24h' | '12h'}
        onChange={(v) => repos.preferences.update({ timeFormat: v })}
        options={[
          { value: '24h', label: t('settings.time24') },
          { value: '12h', label: t('settings.time12') },
        ]}
        testID="settings-time-format"
      />
      <Select<string>
        label={t('settings.weekStart')}
        value={String(prefs.weekStart)}
        onChange={(v) => repos.preferences.update({ weekStart: Number(v) })}
        options={[1, 0, 6].map((d) => ({ value: String(d), label: weekdayName(d, 'long') }))}
        testID="settings-week-start"
      />
      <Select<string>
        label={t('settings.timeZone')}
        value={
          prefs.timezoneMode === 'fixed' && prefs.fixedTimezone ? prefs.fixedTimezone : 'device'
        }
        onChange={(v) =>
          repos.preferences.update(
            v === 'device'
              ? { timezoneMode: 'device', fixedTimezone: null }
              : { timezoneMode: 'fixed', fixedTimezone: v },
          )
        }
        options={[
          { value: 'device', label: t('settings.deviceZone', { zone: device }) },
          ...zones.map((z) => ({ value: z, label: z })),
        ]}
        testID="settings-time-zone"
      />
      <Text variant="caption" color="textSecondary">
        {t('settings.timeZoneHint')}
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

/** Planning (approved design 26-planning): planner hours and defaults for new events and tasks. */
export function PlanningScreen() {
  const repos = useRepositories();
  const toast = useToast();
  const prefs = usePreferences();
  if (!prefs) return null;
  const setHours = (patch: { plannerStart?: string; plannerEnd?: string }) => {
    const start = patch.plannerStart ?? prefs.plannerStart;
    const end = patch.plannerEnd ?? prefs.plannerEnd;
    if (start >= end) {
      toast({ message: t('settings.hoursOrder') });
      return;
    }
    repos.preferences.update(patch);
  };
  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-planning">
      <Text variant="display" accessibilityRole="header">
        {t('settings.planning')}
      </Text>
      <SectionHeader title={t('settings.plannerHours')} />
      <TimeField
        label={t('settings.dayStarts')}
        value={fromHhmm(prefs.plannerStart)}
        onChange={(d) => setHours({ plannerStart: toHhmm(d) })}
        testID="settings-planner-start"
      />
      <TimeField
        label={t('settings.dayEnds')}
        value={fromHhmm(prefs.plannerEnd)}
        onChange={(d) => setHours({ plannerEnd: toHhmm(d) })}
        testID="settings-planner-end"
      />
      <SectionHeader title={t('settings.defaults')} />
      <Select<string>
        label={t('settings.eventDuration')}
        value={String(prefs.defaultEventMinutes)}
        onChange={(v) => repos.preferences.update({ defaultEventMinutes: Number(v) })}
        options={[15, 30, 45, 60, 90, 120].map((m) => ({
          value: String(m),
          label: t('count.minutes', { count: m }),
        }))}
        testID="settings-event-duration"
      />
      <Select<'low' | 'medium' | 'high' | 'urgent'>
        label={t('settings.taskPriority')}
        value={prefs.defaultTaskPriority as 'low' | 'medium' | 'high' | 'urgent'}
        onChange={(v) => repos.preferences.update({ defaultTaskPriority: v })}
        options={(['low', 'medium', 'high', 'urgent'] as const).map((p) => ({
          value: p,
          label: t(`priority.${p}`),
        }))}
        testID="settings-task-priority"
      />
      <Select<string>
        label={t('settings.defaultReminder')}
        value={prefs.defaultReminders.length ? String(prefs.defaultReminders[0]) : 'none'}
        onChange={(v) =>
          repos.preferences.update({ defaultReminders: v === 'none' ? [] : [Number(v)] })
        }
        options={[
          { value: 'none', label: t('notifications.noReminder') },
          ...REMINDER_OFFSETS.map((m) => ({ value: String(m), label: offsetLabel(m) })),
        ]}
        testID="settings-default-reminder"
      />
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

const TIMED: NotificationCategory[] = [
  'planning',
  'reflection',
  'weekly_review',
  'projects',
  'goals',
];

/** Notifications (SPEC §16, approved design 26-notifications). */
export function NotificationSettingsScreen() {
  const styles = useStyles();
  const repos = useRepositories();
  const prefs = usePreferences();
  const settings = useRepoQuery(['notification_settings'], (r) => r.notificationSettings.all(), []);
  const { ensure, dialog } = useReminderPermission();
  const [help, setHelp] = useState(false);
  const batteryRestricted = useBatteryRestricted();
  if (!prefs) return null;
  const quietOn = !!prefs.quietHoursStart && !!prefs.quietHoursEnd;
  const anyOn = NOTIFICATION_CATEGORIES.some((c) => settings[c].enabled);
  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-notifications">
      <Text variant="display" accessibilityRole="header">
        {t('settings.notifications')}
      </Text>
      {batteryRestricted && anyOn ? (
        <View style={styles.batteryWarning} testID="notify-battery-warning">
          <Text variant="bodyStrong">{t('notifications.batteryTitle')}</Text>
          <Text variant="label" color="textSecondary">
            {t('notifications.batteryBody')}
          </Text>
          <Button
            label={t('notifications.batteryAction')}
            variant="secondary"
            onPress={() => void requestUnrestricted()}
            testID="notify-battery-allow"
          />
        </View>
      ) : null}
      <SectionHeader title={t('notifications.remindersAndAlerts')} />
      {NOTIFICATION_CATEGORIES.map((c) => (
        <View key={c} style={styles.group}>
          <Switch
            label={t(`notifications.categories.${c}`)}
            description={t(`notifications.categoryHints.${c}`)}
            value={settings[c].enabled}
            onValueChange={(on) => {
              repos.notificationSettings.set(c, { enabled: on });
              if (on) void ensure();
            }}
            testID={`notify-${c}`}
          />
          {TIMED.includes(c) && settings[c].enabled ? (
            <TimeField
              label={t('notifications.time')}
              value={fromHhmm(settings[c].time ?? '09:00')}
              onChange={(d) => repos.notificationSettings.set(c, { time: toHhmm(d) })}
              testID={`notify-${c}-time`}
            />
          ) : null}
        </View>
      ))}
      <SectionHeader title={t('notifications.quietHours')} />
      <Switch
        label={t('notifications.quietHours')}
        description={t('notifications.quietHint')}
        value={quietOn}
        onValueChange={(on) =>
          repos.preferences.update(
            on
              ? { quietHoursStart: '22:00', quietHoursEnd: '07:00' }
              : { quietHoursStart: null, quietHoursEnd: null },
          )
        }
        testID="notify-quiet"
      />
      {quietOn ? (
        <>
          <TimeField
            label={t('notifications.quietFrom')}
            value={fromHhmm(prefs.quietHoursStart!)}
            onChange={(d) => repos.preferences.update({ quietHoursStart: toHhmm(d) })}
          />
          <TimeField
            label={t('notifications.quietTo')}
            value={fromHhmm(prefs.quietHoursEnd!)}
            onChange={(d) => repos.preferences.update({ quietHoursEnd: toHhmm(d) })}
          />
        </>
      ) : null}
      <SectionHeader title={t('settings.privacy')} />
      <Switch
        label={t('notifications.privacy')}
        description={t('notifications.privacyHint')}
        value={prefs.notificationPrivacy}
        onValueChange={(on) => repos.preferences.update({ notificationPrivacy: on })}
        testID="notify-privacy"
      />
      <ListRow
        title={t('notifications.lateTitle')}
        showChevron
        onPress={() => setHelp(true)}
        testID="notify-help"
      />
      <Dialog
        open={help}
        title={t('notifications.lateTitle')}
        message={t('notifications.lateBody')}
        onClose={() => setHelp(false)}
        primaryAction={{
          label: t('notifications.openSettings'),
          onPress: () => {
            setHelp(false);
            void Linking.openSettings();
          },
        }}
        secondaryLabel={t('common.close')}
      />
      {dialog}
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

/** Privacy & security (SPEC §17, approved design 27-privacy-security). */
export function PrivacyScreen() {
  const repos = useRepositories();
  const toast = useToast();
  const prefs = usePreferences();
  const lock = useLock();
  if (!prefs) return null;

  // Turning a lock on or off needs the device's own authentication first.
  const toggleLock = async (key: 'appLock' | 'journalLock' | 'financeLock', on: boolean) => {
    if (!(await lock.available())) {
      toast({ message: t('lock.unavailable') });
      return;
    }
    if (!(await lock.authenticate())) return;
    repos.preferences.update({ [key]: on });
  };
  const timeoutLabel = (s: number) =>
    s === 0
      ? t('lock.immediately')
      : s < 3600
        ? t('count.minutes', { count: s / 60 })
        : t('lock.hour');

  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-privacy">
      <Text variant="display" accessibilityRole="header">
        {t('settings.privacy')}
      </Text>
      <SectionHeader title={t('lock.appLock')} />
      <Switch
        label={t('lock.appLockLabel')}
        value={prefs.appLock}
        onValueChange={(on) => void toggleLock('appLock', on)}
        testID="privacy-app-lock"
      />
      <Select<string>
        label={t('lock.relockAfter')}
        value={String(prefs.lockTimeout)}
        onChange={(v) => repos.preferences.update({ lockTimeout: Number(v) })}
        options={LOCK_TIMEOUTS.map((s) => ({ value: String(s), label: timeoutLabel(s) }))}
        testID="privacy-timeout"
      />
      <SectionHeader title={t('lock.protect')} />
      <Switch
        label={t('lock.journal')}
        value={prefs.journalLock}
        onValueChange={(on) => void toggleLock('journalLock', on)}
        testID="privacy-journal-lock"
      />
      <Switch
        label={t('lock.finance')}
        value={prefs.financeLock}
        onValueChange={(on) => void toggleLock('financeLock', on)}
        testID="privacy-finance-lock"
      />
      <SectionHeader title={t('lock.display')} />
      <Switch
        label={t('finance.hideAmounts')}
        value={prefs.hideAmounts}
        onValueChange={(on) => repos.preferences.update({ hideAmounts: on })}
        testID="privacy-hide-amounts"
      />
      <Switch
        label={t('lock.hidePreviews')}
        value={prefs.hideJournalPreviews}
        onValueChange={(on) => repos.preferences.update({ hideJournalPreviews: on })}
        testID="privacy-hide-previews"
      />
      <Text variant="caption" color="textSecondary">
        {t('lock.notEncryption')}
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------------------------------------- */

const LICENCES = [
  ['Expo, React Native, React', 'MIT'],
  ['Drizzle ORM, Zod, i18next, Zustand', 'MIT'],
  ['Supabase JS', 'MIT'],
  ['Lucide icons', 'ISC'],
  ['Cormorant Garamond, Manrope (Google Fonts)', 'SIL Open Font License 1.1'],
  ['date-fns, @date-fns/tz', 'MIT'],
  ['FlashList, Reanimated, Gesture Handler', 'MIT'],
  ['intl-pluralrules', 'ISC'],
] as const;

/** About (SPEC §18): version, privacy information, open-source licences. */
export function AboutScreen() {
  const styles = useStyles();
  const version = Constants.expoConfig?.version ?? '';
  const build = Constants.nativeBuildVersion ?? '—';
  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-about">
      <Text variant="display" accessibilityRole="header">
        {t('settings.about')}
      </Text>
      <Text variant="body">{t('settings.versionLine', { version, build })}</Text>
      <View style={styles.group}>
        <SectionHeader title={t('settings.privacyInfo')} />
        <Text variant="label" color="textSecondary">
          {t('settings.privacyText')}
        </Text>
      </View>
      <View style={styles.group}>
        <SectionHeader title={t('settings.licences')} />
        {LICENCES.map(([name, licence]) => (
          <ListRow
            key={name}
            title={name}
            trailing={
              <Text variant="caption" color="textSecondary">
                {licence}
              </Text>
            }
          />
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  head: { gap: t.spacing.xs, alignItems: 'stretch' },
  group: { gap: t.spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  batteryWarning: {
    gap: t.spacing.xs,
    paddingVertical: t.spacing.md,
    borderTopWidth: t.borderWidth.hairline,
    borderBottomWidth: t.borderWidth.hairline,
    borderColor: t.colors.primary,
  },
}));
