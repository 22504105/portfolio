import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { deviceTimeZone } from '@/config/timezone';
import { weekDays } from '@/domain/calendar';
import type { Day } from '@/domain/dates';
import { hhmmToMinutes, minutesToHhmm } from '@/domain/time';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

import { formatDay, longDate, openEntry } from './format';
import { TIME_COLUMN, TimeGrid } from './TimeGrid';
import { useAgenda } from './useAgenda';

/**
 * Week timeline (SPEC §11.1, approved design 05-calendar-week): all seven days at once, all-day
 * strip on top, planner hours with 08:00 first in view. Tapping a day header opens the day view;
 * tapping an empty slot starts a new event there.
 */
export function WeekView({
  anchor,
  today,
  weekStart,
  plannerStart,
  plannerEnd,
  timeFormat,
  now,
  onOpenDay,
}: {
  anchor: Day;
  today: Day;
  weekStart: number;
  plannerStart: string;
  plannerEnd: string;
  timeFormat: '24h' | '12h';
  now: Date;
  onOpenDay: (day: Day) => void;
}) {
  const styles = useStyles();
  const days = weekDays(anchor, weekStart);
  const agendas = useAgenda(days[0], days[6]);
  const timeZone = deviceTimeZone();
  const hasAllDay = days.some((d) => (agendas.get(d)?.allDay.length ?? 0) > 0);

  return (
    <View style={styles.root} testID="calendar-week">
      <View style={styles.header}>
        <View style={{ width: TIME_COLUMN }} />
        {days.map((day) => {
          const isToday = day === today;
          return (
            <Pressable
              key={day}
              onPress={() => onOpenDay(day)}
              accessibilityRole="button"
              accessibilityLabel={longDate(day)}
              testID={`week-day-${day}`}
              style={styles.dayHead}>
              <Text variant="micro" color={isToday ? 'primary' : 'textSecondary'} numberOfLines={1}>
                {formatDay(day, { weekday: 'short' }).replace('.', '').toUpperCase()}
              </Text>
              <View style={[styles.dayNumber, isToday && styles.today]}>
                <Text variant="label" color={isToday ? 'onPrimary' : 'text'}>
                  {Number(day.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {hasAllDay ? (
        <View style={styles.allDay}>
          <Text
            variant="micro"
            color="textSecondary"
            style={{ width: TIME_COLUMN }}
            numberOfLines={2}>
            {t('calendar.allDayShort')}
          </Text>
          {days.map((day) => (
            <View key={day} style={styles.allDayColumn}>
              {(agendas.get(day)?.allDay ?? []).slice(0, 2).map((e) => (
                <Pressable
                  key={e.key}
                  onPress={() => openEntry(e)}
                  accessibilityRole="button"
                  accessibilityLabel={`${e.title}, ${t('calendar.allDay')}`}
                  style={styles.allDayChip}>
                  <Text variant="micro" numberOfLines={1}>
                    {e.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.grid}>
        <TimeGrid
          days={days}
          agendas={agendas}
          timeZone={timeZone}
          gridStart={hhmmToMinutes(plannerStart)}
          gridEnd={hhmmToMinutes(plannerEnd)}
          compact
          timeFormat={timeFormat}
          now={now}
          initialMinute={8 * 60}
          onPressEntry={openEntry}
          onPressSlot={(day, minute) =>
            router.push({
              pathname: '/create/[kind]',
              params: { kind: 'event', date: day, time: minutesToHhmm(minute) },
            })
          }
          testID="week-grid"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    paddingBottom: t.spacing.xxs,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  dayHead: { flex: 1, alignItems: 'center', gap: 2, minHeight: t.touchTarget },
  dayNumber: {
    width: 28,
    height: 28,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: { backgroundColor: t.colors.primary },
  allDay: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: t.spacing.xxs,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  allDayColumn: { flex: 1, gap: 2, paddingHorizontal: 1 },
  allDayChip: {
    backgroundColor: t.colors.blush,
    borderRadius: t.radius.sm,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  grid: { flex: 1 },
}));
