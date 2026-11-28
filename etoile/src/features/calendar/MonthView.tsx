import { Pressable, View } from 'react-native';

import { EntityMarker, SectionHeader, Text } from '@/components/ui';
import { dayMarkers } from '@/domain/agenda';
import { monthGrid } from '@/domain/calendar';
import type { Day } from '@/domain/dates';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

import { AgendaList } from './AgendaList';
import { formatDay, longDate } from './format';
import { useAgenda } from './useAgenda';

/**
 * Month grid with entity markers per day (SPEC §11.1, approved design 04-calendar-month). Tapping
 * a day opens the day view; the agenda below lists the selected day.
 */
export function MonthView({
  month,
  selectedDay,
  today,
  weekStart,
  timeFormat,
  onOpenDay,
}: {
  month: Day;
  selectedDay: Day;
  today: Day;
  weekStart: number;
  timeFormat: '24h' | '12h';
  onOpenDay: (day: Day) => void;
}) {
  const styles = useStyles();
  const grid = monthGrid(month, weekStart);
  const agendas = useAgenda(grid[0][0], grid[5][6]);
  const monthKey = month.slice(0, 7);

  return (
    <View style={styles.root} testID="calendar-month">
      <View style={styles.weekRow} importantForAccessibility="no-hide-descendants">
        {grid[0].map((day) => (
          <Text
            key={day}
            variant="eyebrow"
            color="textSecondary"
            align="center"
            style={styles.cell}>
            {formatDay(day, { weekday: 'short' }).replace('.', '')}
          </Text>
        ))}
      </View>
      {grid.map((week) => (
        <View key={week[0]} style={styles.weekRow}>
          {week.map((day) => {
            const inMonth = day.slice(0, 7) === monthKey;
            const isToday = day === today;
            const markers = dayMarkers(agendas.get(day));
            return (
              <Pressable
                key={day}
                onPress={() => onOpenDay(day)}
                accessibilityRole="button"
                accessibilityLabel={`${longDate(day)}${markers.length ? `, ${t('calendar.hasItems')}` : ''}`}
                accessibilityState={{ selected: day === selectedDay }}
                testID={`month-day-${day}`}
                style={({ pressed }) => [styles.cell, styles.dayCell, pressed && styles.pressed]}>
                <View style={[styles.number, isToday && styles.today]}>
                  <Text
                    variant="label"
                    color={isToday ? 'onPrimary' : inMonth ? 'text' : 'disabledText'}>
                    {Number(day.slice(8))}
                  </Text>
                </View>
                <View style={styles.markers}>
                  {markers.slice(0, 4).map((m) => (
                    <EntityMarker key={m} kind={m} size={6} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend} importantForAccessibility="no-hide-descendants">
        {(
          [
            ['event', 'calendar.legendEvents'],
            ['task', 'calendar.legendTasks'],
            ['projectDeadline', 'calendar.legendDeadlines'],
            ['goalDeadline', 'calendar.legendGoals'],
          ] as const
        ).map(([kind, key]) => (
          <View key={kind} style={styles.legendItem}>
            <EntityMarker kind={kind} size={7} />
            <Text variant="caption" color="textSecondary">
              {t(key)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.agenda}>
        <SectionHeader title={t('calendar.agenda', { date: longDate(selectedDay) })} />
        <AgendaList agenda={agendas.get(selectedDay)} timeFormat={timeFormat} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xxs },
  weekRow: { flexDirection: 'row' },
  cell: { flex: 1 },
  dayCell: {
    alignItems: 'center',
    paddingVertical: t.spacing.xxs,
    minHeight: t.touchTarget,
    borderRadius: t.radius.md,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  number: {
    width: 30,
    height: 30,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: { backgroundColor: t.colors.primary },
  markers: { flexDirection: 'row', gap: 2, height: 8, alignItems: 'center' },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.xs,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  agenda: { gap: t.spacing.xs, marginTop: t.spacing.md },
}));
