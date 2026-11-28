import { ChevronRight, Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BottomSheet, Button, Chip, DateField, IconButton, Text } from '@/components/ui';
import { addDays, localDay, type Day } from '@/domain/dates';
import {
  parseRRule,
  toRRule,
  type Frequency,
  type RecurrenceEnd,
  type RecurrenceSpec,
} from '@/domain/recurrence';
import { hasWeekday, toggleWeekday, weekdayOrder } from '@/domain/weekdays';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

const FREQ_UNIT = {
  daily: 'count.days',
  weekly: 'count.weeks',
  monthly: 'count.months',
  yearly: 'count.years',
} as const;

function weekdayName(day: number, style: 'short' | 'long' | 'narrow'): string {
  return new Intl.DateTimeFormat(currentLocale(), { weekday: style }).format(
    new Date(2024, 0, 7 + day),
  );
}

const fromDay = (day: Day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Human summary of a rule: "Every 2 weeks on Mon, Wed · 5 times". */
export function describeRRule(rrule: string | null | undefined, weekStart = 1): string {
  const spec = parseRRule(rrule);
  if (!spec) return t('recurrence.never');
  let text =
    spec.interval === 1
      ? t(`recurrence.every.${spec.freq}`)
      : t('recurrence.everyN', { unit: t(FREQ_UNIT[spec.freq], { count: spec.interval }) });
  if (spec.freq === 'weekly' && spec.byWeekday.length) {
    const days = weekdayOrder(weekStart)
      .filter((d) => spec.byWeekday.includes(d))
      .map((d) => weekdayName(d, 'short'));
    text += ` · ${days.join(', ')}`;
  }
  if (spec.end.type === 'count') text += ` · ${t('count.times', { count: spec.end.count })}`;
  if (spec.end.type === 'until') {
    text += ` · ${t('recurrence.untilShort', {
      date: new Intl.DateTimeFormat(currentLocale(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(fromDay(spec.end.until)),
    })}`;
  }
  return text;
}

/**
 * Repeat row + editor sheet (SPEC §11.2): daily, weekly with weekdays, monthly, yearly, every N
 * units, ends never / on a date / after N times. Produces the RRULE subset of `domain/recurrence`.
 */
export function RecurrencePicker({
  value,
  onChange,
  startDay,
  weekStart,
  forTask = false,
  testID,
}: {
  value: string | null;
  onChange: (rrule: string | null) => void;
  /** First occurrence day (weekly default weekday, monthly anchor). */
  startDay: Day;
  weekStart: number;
  /** Task series keep their day of month when months are shorter (BYMONTHDAY). */
  forTask?: boolean;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const summary = describeRRule(value, weekStart);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('recurrence.label')}: ${summary}`}
        testID={testID}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text variant="body">{t('recurrence.label')}</Text>
        <View style={styles.value}>
          <Text
            variant="body"
            color={value ? 'primary' : 'textSecondary'}
            numberOfLines={1}
            style={styles.shrink}>
            {summary}
          </Text>
          <ChevronRight size={theme.iconSize.sm} color={theme.colors.textSecondary} />
        </View>
      </Pressable>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t('recurrence.label')}>
        {open ? (
          <Editor
            initial={parseRRule(value)}
            startDay={startDay}
            weekStart={weekStart}
            forTask={forTask}
            onDone={(rrule) => {
              onChange(rrule);
              setOpen(false);
            }}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

function Editor({
  initial,
  startDay,
  weekStart,
  forTask,
  onDone,
}: {
  initial: RecurrenceSpec | null;
  startDay: Day;
  weekStart: number;
  forTask: boolean;
  onDone: (rrule: string | null) => void;
}) {
  const styles = useStyles();
  const startWeekday = fromDay(startDay).getDay();
  const [freq, setFreq] = useState<Frequency | 'never'>(initial?.freq ?? 'never');
  const [interval, setInterval] = useState(initial?.interval ?? 1);
  const [mask, setMask] = useState(
    initial?.byWeekday.length
      ? initial.byWeekday.reduce((m, d) => m | (1 << d), 0)
      : 1 << startWeekday,
  );
  const [end, setEnd] = useState<RecurrenceEnd>(initial?.end ?? { type: 'never' });

  const done = () => {
    if (freq === 'never') return onDone(null);
    const byWeekday =
      freq === 'weekly' ? [0, 1, 2, 3, 4, 5, 6].filter((d) => hasWeekday(mask, d)) : [];
    onDone(
      toRRule({
        freq,
        interval,
        byWeekday,
        byMonthDay: forTask && freq === 'monthly' ? Number(startDay.slice(8)) : null,
        end,
      }),
    );
  };

  return (
    <View style={styles.editor}>
      <View style={styles.chips}>
        {(['never', 'daily', 'weekly', 'monthly', 'yearly'] as const).map((f) => (
          <Chip
            key={f}
            label={t(`recurrence.freq.${f}`)}
            selected={freq === f}
            onPress={() => setFreq(f)}
            testID={`recurrence-${f}`}
          />
        ))}
      </View>

      {freq !== 'never' ? (
        <>
          <View style={styles.stepperRow}>
            <Text variant="body" style={styles.grow}>
              {t('recurrence.everyN', { unit: t(FREQ_UNIT[freq], { count: interval }) })}
            </Text>
            <IconButton
              icon={Minus}
              variant="outline"
              accessibilityLabel={t('habitLog.decrease')}
              disabled={interval <= 1}
              onPress={() => setInterval((n) => Math.max(1, n - 1))}
              testID="recurrence-interval-minus"
            />
            <IconButton
              icon={Plus}
              variant="outline"
              accessibilityLabel={t('habitLog.increase')}
              onPress={() => setInterval((n) => Math.min(99, n + 1))}
              testID="recurrence-interval-plus"
            />
          </View>

          {freq === 'weekly' ? (
            <View style={styles.weekdays}>
              {weekdayOrder(weekStart).map((d) => {
                const selected = hasWeekday(mask, d);
                return (
                  <Pressable
                    key={d}
                    onPress={() => {
                      const next = toggleWeekday(mask, d);
                      if (next !== 0) setMask(next);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={weekdayName(d, 'long')}
                    testID={`recurrence-weekday-${d}`}
                    style={[styles.weekday, selected && styles.weekdaySelected]}>
                    <Text variant="label" color={selected ? 'onPrimary' : 'text'}>
                      {weekdayName(d, 'narrow')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <Text variant="eyebrow" color="textSecondary">
            {t('recurrence.ends')}
          </Text>
          <View style={styles.chips}>
            <Chip
              label={t('recurrence.endNever')}
              selected={end.type === 'never'}
              onPress={() => setEnd({ type: 'never' })}
              testID="recurrence-end-never"
            />
            <Chip
              label={t('recurrence.endOn')}
              selected={end.type === 'until'}
              onPress={() => setEnd({ type: 'until', until: addDays(startDay, 30) })}
              testID="recurrence-end-until"
            />
            <Chip
              label={t('recurrence.endAfter')}
              selected={end.type === 'count'}
              onPress={() => setEnd({ type: 'count', count: 10 })}
              testID="recurrence-end-count"
            />
          </View>
          {end.type === 'until' ? (
            <DateField
              label={t('recurrence.endOn')}
              value={fromDay(end.until)}
              onChange={(d) => {
                const day = localDay(d);
                setEnd({ type: 'until', until: day < startDay ? startDay : day });
              }}
              testID="recurrence-until"
            />
          ) : null}
          {end.type === 'count' ? (
            <View style={styles.stepperRow}>
              <Text variant="body" style={styles.grow}>
                {t('count.times', { count: end.count })}
              </Text>
              <IconButton
                icon={Minus}
                variant="outline"
                accessibilityLabel={t('habitLog.decrease')}
                disabled={end.count <= 1}
                onPress={() => setEnd({ type: 'count', count: Math.max(1, end.count - 1) })}
                testID="recurrence-count-minus"
              />
              <IconButton
                icon={Plus}
                variant="outline"
                accessibilityLabel={t('habitLog.increase')}
                onPress={() => setEnd({ type: 'count', count: Math.min(999, end.count + 1) })}
                testID="recurrence-count-plus"
              />
            </View>
          ) : null}
        </>
      ) : null}

      <Button label={t('common.confirm')} onPress={done} fullWidth testID="recurrence-done" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.spacing.sm,
    minHeight: 56,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  value: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  editor: { gap: t.spacing.md, paddingBottom: t.spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  weekdays: { flexDirection: 'row', justifyContent: 'space-between' },
  weekday: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdaySelected: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
}));
