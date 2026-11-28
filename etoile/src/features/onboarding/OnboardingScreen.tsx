import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, SegmentedControl, Text, TextField } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { INTERESTS, ONBOARDING_CURRENCIES, type Interest } from '@/domain/onboarding';
import { formatClock, hhmmToMinutes } from '@/domain/time';
import { currentLocale, i18n, t, type Language } from '@/i18n';
import { useOnboardingStore, type OnboardingDraft, type OnboardingStep } from '@/stores/onboarding';
import { makeStyles } from '@/theme';

import { completeOnboarding } from './complete';
import { HourStepper, OnboardingHeader, StepDots, WelcomeStar } from './parts';

const TOTAL_STEPS = 5;

function initialDraft(): OnboardingDraft {
  return {
    name: '',
    language: (i18n.language === 'ru' ? 'ru' : 'en') as Language,
    interests: [],
    weekStart: 1,
    timeFormat: '24h',
    plannerStart: '06:00',
    plannerEnd: '23:00',
    currency: 'EUR',
  };
}

/** Localized weekday name for a JS weekday (0 = Sunday), capitalised. */
function weekdayName(day: number): string {
  // 7 January 2024 was a Sunday.
  const name = new Intl.DateTimeFormat(currentLocale(), { weekday: 'long' }).format(
    new Date(2024, 0, 7 + day),
  );
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const hour = (hhmm: string) => hhmmToMinutes(hhmm) / 60;
const toHhmm = (h: number) => `${String(h).padStart(2, '0')}:00`;

/**
 * Onboarding (SPEC §9.1): welcome → name + language → interests → planning → finish. Local only,
 * no account, no notification permission. Nothing is stored until "Start using ÉTOILE", except the
 * language, which applies immediately so the next steps are already in it.
 */
export function OnboardingScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const repos = useRepositories();
  const { step, draft, setStep, start, update, reset } = useOnboardingStore();
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    start(initialDraft());
  }, [start]);

  // Android back goes to the previous step instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0) return false;
      setStep((step - 1) as OnboardingStep);
      return true;
    });
    return () => sub.remove();
  }, [step, setStep]);

  if (!draft) return null;

  const next = () => setStep(Math.min(step + 1, TOTAL_STEPS - 1) as OnboardingStep);
  const back = () => setStep(Math.max(step - 1, 0) as OnboardingStep);

  const chooseLanguage = (language: Language) => {
    update({ language });
    // Applies at once (D-023 remounts the tree; the draft lives in the store and survives).
    repos.preferences.update({ language });
  };

  const finish = () => {
    try {
      completeOnboarding(
        repos,
        draft,
        {
          interest: (key) => t(`onboarding.interests.${key}`),
          habit: (key) => t(`categories.habit.${key}`),
        },
        new Date().toISOString(),
      );
      reset();
      router.replace('/');
    } catch (error) {
      console.error('[onboarding] save failed', error);
      setSaveError(true);
    }
  };

  const plannerValid = draft.plannerStart < draft.plannerEnd;

  let body: React.ReactNode;
  let action: { label: string; onPress: () => void; disabled?: boolean };

  switch (step) {
    case 0:
      body = (
        <View style={styles.welcome} testID="onboarding-welcome">
          <View style={styles.star} pointerEvents="none">
            <WelcomeStar />
          </View>
          <Text variant="eyebrow" color="primary">
            {t('onboarding.welcomeEyebrow')}
          </Text>
          <Text variant="display" accessibilityRole="header">
            {t('onboarding.welcomeTitle')}
          </Text>
          <View style={styles.rule} />
          <Text variant="body">{t('onboarding.welcomeBody')}</Text>
        </View>
      );
      action = { label: t('onboarding.begin'), onPress: next };
      break;

    case 1:
      body = (
        <View style={styles.stepBody} testID="onboarding-identity">
          <StepTitle step={1} title={t('onboarding.identityTitle')} />
          <Text variant="label" color="textSecondary">
            {t('onboarding.identityBody')}
          </Text>
          <TextField
            label={t('onboarding.nameLabel')}
            hint={t('onboarding.nameHint')}
            value={draft.name}
            onChangeText={(name) => update({ name })}
            maxLength={80}
            autoCapitalize="words"
            autoComplete="given-name"
            returnKeyType="done"
            testID="onboarding-name"
          />
          <View style={styles.field}>
            <Text variant="eyebrow" color="textSecondary">
              {t('onboarding.languageLabel')}
            </Text>
            <SegmentedControl<Language>
              segments={[
                { value: 'en', label: 'English' },
                { value: 'ru', label: 'Русский' },
              ]}
              value={draft.language}
              onChange={chooseLanguage}
              accessibilityLabel={t('onboarding.languageLabel')}
              testID="onboarding-language"
            />
          </View>
        </View>
      );
      action = { label: t('onboarding.continue'), onPress: next };
      break;

    case 2: {
      const toggle = (key: Interest) =>
        update({
          interests: draft.interests.includes(key)
            ? draft.interests.filter((i) => i !== key)
            : [...draft.interests, key],
        });
      body = (
        <View style={styles.stepBody} testID="onboarding-interests">
          <StepTitle step={2} title={t('onboarding.interestsTitle')} />
          <Text variant="label" color="textSecondary">
            {t('onboarding.interestsBody')}
          </Text>
          <View style={styles.chips}>
            {INTERESTS.map((key) => (
              <Chip
                key={key}
                label={t(`onboarding.interests.${key}`)}
                selected={draft.interests.includes(key)}
                onPress={() => toggle(key)}
                testID={`onboarding-interest-${key}`}
              />
            ))}
          </View>
          <Text variant="caption" color="textSecondary">
            {t('onboarding.interestsHint')}
          </Text>
        </View>
      );
      action = { label: t('onboarding.continue'), onPress: next };
      break;
    }

    case 3: {
      const start = hour(draft.plannerStart);
      const end = hour(draft.plannerEnd);
      body = (
        <View style={styles.stepBody} testID="onboarding-planning">
          <StepTitle step={3} title={t('onboarding.planningTitle')} />
          <Text variant="label" color="textSecondary">
            {t('onboarding.planningBody')}
          </Text>
          <View style={styles.field}>
            <Text variant="eyebrow" color="textSecondary">
              {t('onboarding.weekStart')}
            </Text>
            <SegmentedControl<'1' | '0'>
              segments={[
                { value: '1', label: weekdayName(1) },
                { value: '0', label: weekdayName(0) },
              ]}
              value={draft.weekStart === 0 ? '0' : '1'}
              onChange={(v) => update({ weekStart: Number(v) })}
              accessibilityLabel={t('onboarding.weekStart')}
              testID="onboarding-week-start"
            />
          </View>
          <View style={styles.field}>
            <Text variant="eyebrow" color="textSecondary">
              {t('onboarding.timeDisplay')}
            </Text>
            <SegmentedControl<'24h' | '12h'>
              segments={[
                {
                  value: '24h',
                  label: `${t('onboarding.time24')} · ${formatClock('14:30', '24h', currentLocale())}`,
                },
                {
                  value: '12h',
                  label: `${t('onboarding.time12')} · ${formatClock('14:30', '12h', currentLocale())}`,
                },
              ]}
              value={draft.timeFormat}
              onChange={(timeFormat) => update({ timeFormat })}
              accessibilityLabel={t('onboarding.timeDisplay')}
              testID="onboarding-time-format"
            />
          </View>
          <View style={styles.field}>
            <Text variant="eyebrow" color="textSecondary">
              {t('onboarding.plannerHours')}
            </Text>
            <View style={styles.row}>
              <HourStepper
                label={t('onboarding.plannerFrom')}
                value={start}
                min={0}
                max={22}
                onChange={(h) => update({ plannerStart: toHhmm(h) })}
                testID="onboarding-planner-start"
              />
              <HourStepper
                label={t('onboarding.plannerTo')}
                value={end}
                min={1}
                max={23}
                onChange={(h) => update({ plannerEnd: toHhmm(h) })}
                testID="onboarding-planner-end"
              />
            </View>
            <Text variant="caption" color={plannerValid ? 'textSecondary' : 'error'}>
              {plannerValid ? t('onboarding.plannerHint') : t('onboarding.plannerOrder')}
            </Text>
          </View>
          <View style={styles.field}>
            <Text variant="eyebrow" color="textSecondary">
              {t('onboarding.currency')}
            </Text>
            <View style={styles.chips}>
              {ONBOARDING_CURRENCIES.map((code) => (
                <Chip
                  key={code}
                  label={code}
                  selected={draft.currency === code}
                  onPress={() => update({ currency: code })}
                  testID={`onboarding-currency-${code}`}
                />
              ))}
            </View>
            <Text variant="caption" color="textSecondary">
              {t('onboarding.currencyHint')}
            </Text>
          </View>
        </View>
      );
      action = { label: t('onboarding.continue'), onPress: next, disabled: !plannerValid };
      break;
    }

    default: {
      const interests = INTERESTS.filter((i) => draft.interests.includes(i)).map((i) =>
        t(`onboarding.interests.${i}`),
      );
      const name = draft.name.trim();
      const lines = [
        interests.length
          ? t('onboarding.summaryInterests', { list: interests.join(', ') })
          : t('onboarding.summaryNoInterests'),
        t('onboarding.summaryWeek', {
          day: weekdayName(draft.weekStart),
          clock: t(draft.timeFormat === '24h' ? 'onboarding.time24' : 'onboarding.time12'),
        }),
        t('onboarding.summaryPlanner', {
          from: formatClock(draft.plannerStart, draft.timeFormat, currentLocale()),
          to: formatClock(draft.plannerEnd, draft.timeFormat, currentLocale()),
        }),
        t('onboarding.summaryCurrency', { currency: draft.currency }),
      ];
      body = (
        <View style={styles.stepBody} testID="onboarding-finish">
          <Text variant="eyebrow" color="primary">
            {t('onboarding.step', { step: 5, total: TOTAL_STEPS })}
          </Text>
          <Text variant="display" accessibilityRole="header">
            {t('onboarding.finishTitle')}
          </Text>
          <View style={styles.shortRule} />
          <Text variant="diary">
            {name ? t('onboarding.finishWelcomeName', { name }) : t('onboarding.finishWelcome')}
          </Text>
          <View style={styles.summary}>
            {lines.map((line, i) => (
              <View key={i} style={[styles.summaryRow, i > 0 && styles.summaryDivider]}>
                <Text variant="label" color="rosewood">
                  ✦
                </Text>
                <Text variant="label" style={styles.flex}>
                  {line}
                </Text>
              </View>
            ))}
          </View>
          {saveError ? (
            <Text variant="label" color="error" accessibilityLiveRegion="polite">
              {t('onboarding.saveError')}
            </Text>
          ) : null}
        </View>
      );
      action = { label: t('onboarding.start'), onPress: finish };
    }
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { paddingTop: insets.top }]}
      testID="screen-onboarding">
      {step > 0 ? (
        <View style={styles.headerWrap}>
          <OnboardingHeader onBack={back} />
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={[styles.content, step === 0 && styles.contentCentered]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <StepDots step={step} total={TOTAL_STEPS} />
        <Button
          label={action.label}
          onPress={action.onPress}
          disabled={action.disabled}
          fullWidth
          testID="onboarding-next"
        />
        {step === TOTAL_STEPS - 1 ? (
          <Text variant="caption" color="textSecondary" align="center">
            {t('onboarding.accountLater')}
          </Text>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function StepTitle({ step, title }: { step: number; title: string }) {
  const styles = useStyles();
  return (
    <View>
      <Text variant="eyebrow" color="primary">
        {t('onboarding.step', { step: step + 1, total: TOTAL_STEPS })}
      </Text>
      <Text variant="headline" style={styles.italic} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  italic: { fontFamily: t.typography.display.fontFamily },
  headerWrap: { paddingHorizontal: t.spacing.lg },
  content: {
    flexGrow: 1,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.lg,
    paddingBottom: t.spacing.xl,
  },
  contentCentered: { justifyContent: 'center' },
  welcome: { gap: t.spacing.md },
  star: { position: 'absolute', right: -60, top: -40 },
  rule: { width: 48, height: t.borderWidth.thin, backgroundColor: t.colors.blush },
  shortRule: { width: 48, height: t.borderWidth.thin, backgroundColor: t.colors.border },
  stepBody: { gap: t.spacing.md },
  field: { gap: t.spacing.xs, marginTop: t.spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  row: { flexDirection: 'row', gap: t.spacing.xl },
  summary: {
    borderWidth: t.borderWidth.hairline,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    paddingHorizontal: t.spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.sm,
    alignItems: 'flex-start',
  },
  summaryDivider: { borderTopWidth: t.borderWidth.hairline, borderTopColor: t.colors.border },
  flex: { flex: 1 },
  footer: {
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.lg,
    paddingTop: t.spacing.sm,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
  },
}));
