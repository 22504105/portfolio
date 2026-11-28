import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, SyncStatusBadge, Text } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Day } from '@/domain/dates';
import { longDate } from '@/features/calendar/format';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import type { ReflectionInput } from '@/validation';

const MOODS = ['heavy', 'low', 'steady', 'bright', 'radiant'] as const;
const FIELDS = ['achievements', 'challenges', 'gratitude', 'notes'] as const;

/**
 * Daily reflection (SPEC §11.4, approved design 09-reflection): mood in words, energy 1–5 and four
 * short prompts in the diary type. Saves itself a moment after each change (no Save button to
 * forget); one reflection per day.
 */
export function ReflectionScreen({ date }: { date: Day }) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const [value, setValue] = useState<ReflectionInput>(() => {
    const row = repos.reflections.get(date);
    return {
      mood: row?.mood ?? null,
      energy: row?.energy ?? null,
      achievements: row?.achievements ?? '',
      challenges: row?.challenges ?? '',
      gratitude: row?.gratitude ?? '',
      notes: row?.notes ?? '',
    };
  });
  const [saved, setSaved] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(() => {
      repos.reflections.save(date, {
        ...value,
        achievements: value.achievements?.trim() || null,
        challenges: value.challenges?.trim() || null,
        gratitude: value.gratitude?.trim() || null,
        notes: value.notes?.trim() || null,
      });
      setSaved(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [value, date, repos]);

  const change = (patch: Partial<ReflectionInput>) => {
    dirty.current = true;
    setSaved(false);
    setValue((v) => ({ ...v, ...patch }));
  };

  return (
    <Screen header={<TopBar title={t('calendar.day')} />} testID="screen-reflection">
      <View style={styles.head}>
        <View style={styles.headRow}>
          <Text variant="eyebrow" color="textSecondary" style={styles.flex}>
            {t('reflection.eyebrow')}
          </Text>
          {saved ? <SyncStatusBadge status="saved" testID="reflection-saved" /> : null}
        </View>
        <Text variant="display" accessibilityRole="header">
          {longDate(date)}
        </Text>
      </View>

      <View style={styles.block}>
        <Text variant="eyebrow" color="textSecondary">
          {t('reflection.mood')}
        </Text>
        <View style={styles.moods} accessibilityRole="radiogroup">
          {MOODS.map((mood, i) => {
            const selected = value.mood === i + 1;
            return (
              <Pressable
                key={mood}
                onPress={() => change({ mood: selected ? null : i + 1 })}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                testID={`reflection-mood-${i + 1}`}
                style={styles.mood}>
                <Text variant="micro" color="primary" style={!selected && styles.hidden}>
                  ✦
                </Text>
                <Text
                  variant="label"
                  color={selected ? 'primary' : 'textSecondary'}
                  numberOfLines={1}
                  adjustsFontSizeToFit>
                  {t(`reflection.moods.${mood}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.energyRow}>
        <Text variant="eyebrow" color="textSecondary">
          {t('reflection.energy')}
        </Text>
        <View
          style={styles.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('reflection.energy')}
          accessibilityValue={{ min: 0, max: 5, now: value.energy ?? 0 }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const current = value.energy ?? 0;
            const next =
              e.nativeEvent.actionName === 'increment'
                ? Math.min(5, current + 1)
                : Math.max(0, current - 1);
            change({ energy: next || null });
          }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              onPress={() => change({ energy: value.energy === n ? null : n })}
              hitSlop={6}
              testID={`reflection-energy-${n}`}
              style={[styles.dot, (value.energy ?? 0) >= n && styles.dotOn]}
            />
          ))}
        </View>
        <Text variant="label" color="textSecondary">
          {value.energy ? t('reflection.energyOf', { value: value.energy }) : ''}
        </Text>
      </View>

      {FIELDS.map((field) => (
        <View key={field} style={styles.prompt}>
          <Text variant="eyebrow" color="textSecondary">
            {t(`reflection.prompts.${field}`)}
          </Text>
          <TextInput
            value={value[field] ?? ''}
            onChangeText={(text) => change({ [field]: text })}
            placeholder={field === 'notes' ? t('reflection.writeFreely') : undefined}
            placeholderTextColor={theme.colors.disabledText}
            multiline
            maxLength={5000}
            accessibilityLabel={t(`reflection.prompts.${field}`)}
            selectionColor={theme.colors.primary}
            style={styles.input}
            testID={`reflection-${field}`}
          />
        </View>
      ))}

      <Button
        label={t('reflection.previous')}
        variant="ghost"
        onPress={() => router.push('/reflections')}
        style={styles.center}
        testID="reflection-previous"
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  head: { gap: t.spacing.xxs },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  block: { gap: t.spacing.xs },
  moods: { flexDirection: 'row', justifyContent: 'space-between' },
  mood: { flex: 1, alignItems: 'center', minHeight: t.touchTarget, justifyContent: 'center' },
  hidden: { opacity: 0 },
  energyRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  dots: { flexDirection: 'row', gap: t.spacing.xs, flex: 1 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.sage,
  },
  dotOn: { backgroundColor: t.colors.sage },
  prompt: {
    gap: t.spacing.xxs,
    paddingBottom: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  input: {
    ...t.typography.diary,
    color: t.colors.text,
    minHeight: 56,
    padding: 0,
    textAlignVertical: 'top',
  },
  center: { alignSelf: 'center' },
}));
