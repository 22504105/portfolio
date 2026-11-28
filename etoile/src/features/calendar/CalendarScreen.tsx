import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Button, IconButton, SegmentedControl, Text } from '@/components/ui';
import { usePreferences } from '@/db/hooks';
import { addMonths, weekDays } from '@/domain/calendar';
import { addDays, localDay, type Day } from '@/domain/dates';
import { useNow } from '@/features/today/useToday';
import { t } from '@/i18n';
import { useCalendarStore, type CalendarView } from '@/stores/calendar';
import { makeStyles } from '@/theme';

import { DayView } from './DayView';
import { formatDay, longDate, monthName } from './format';
import { MonthView } from './MonthView';
import { WeekView } from './WeekView';

/** Calendar: month / week / day; the day view is the daily planner (SPEC §11). */
export function CalendarScreen() {
  const styles = useStyles();
  const now = useNow();
  const today = localDay(now);
  const preferences = usePreferences();
  const { view, selectedDay, setView, select, openDay } = useCalendarStore();
  const weekStart = preferences?.weekStart ?? 1;
  const timeFormat = (preferences?.timeFormat ?? '24h') as '24h' | '12h';
  const plannerStart = preferences?.plannerStart ?? '06:00';
  const plannerEnd = preferences?.plannerEnd ?? '23:00';

  const step = (direction: 1 | -1) => {
    if (view === 'month') select(addMonths(selectedDay, direction));
    else select(addDays(selectedDay, direction * (view === 'week' ? 7 : 1)));
  };

  let title: string;
  let subtitle: string | null = null;
  if (view === 'month') {
    title = monthName(selectedDay);
    subtitle = selectedDay.slice(0, 4);
  } else if (view === 'week') {
    const days = weekDays(selectedDay, weekStart);
    const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7);
    title = sameMonth
      ? `${Number(days[0].slice(8))}–${formatDay(days[6], { day: 'numeric', month: 'long' })}`
      : `${formatDay(days[0], { day: 'numeric', month: 'short' })} – ${formatDay(days[6], { day: 'numeric', month: 'short' })}`;
    subtitle = days[6].slice(0, 4);
  } else {
    title = longDate(selectedDay);
  }

  const header = (
    <View style={styles.controls}>
      <View style={styles.titleRow}>
        <Text variant="display" numberOfLines={1} style={styles.title} accessibilityRole="header">
          {title}
          {subtitle ? <Text variant="label" color="textSecondary">{`  ${subtitle}`}</Text> : null}
        </Text>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={t('calendar.previous')}
          onPress={() => step(-1)}
          testID="calendar-prev"
        />
        <IconButton
          icon={ChevronRight}
          accessibilityLabel={t('calendar.next')}
          onPress={() => step(1)}
          testID="calendar-next"
        />
      </View>
      <View style={styles.viewRow}>
        <View style={styles.flex}>
          <SegmentedControl<CalendarView>
            segments={[
              { value: 'month', label: t('calendar.month') },
              { value: 'week', label: t('calendar.week') },
              { value: 'day', label: t('calendar.day') },
            ]}
            value={view}
            onChange={setView}
            accessibilityLabel={t('calendar.views')}
            testID="calendar-view"
          />
        </View>
        <Button
          label={t('calendar.today')}
          variant="ghost"
          onPress={() => select(today)}
          disabled={selectedDay === today}
          testID="calendar-today"
        />
      </View>
    </View>
  );

  return (
    <Screen header={<AppHeader />} scroll={false} testID="screen-calendar">
      {header}
      {view === 'week' ? (
        <WeekView
          anchor={selectedDay}
          today={today}
          weekStart={weekStart}
          plannerStart={plannerStart}
          plannerEnd={plannerEnd}
          timeFormat={timeFormat}
          now={now}
          onOpenDay={openDay}
        />
      ) : (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}>
          {view === 'month' ? (
            <MonthView
              month={selectedDay}
              selectedDay={selectedDay}
              today={today}
              weekStart={weekStart}
              timeFormat={timeFormat}
              onOpenDay={openDay}
            />
          ) : (
            <DayView
              key={selectedDay as Day}
              day={selectedDay}
              today={today}
              plannerStart={plannerStart}
              plannerEnd={plannerEnd}
              timeFormat={timeFormat}
              now={now}
            />
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  controls: { gap: t.spacing.xs, paddingBottom: t.spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  title: { flex: 1 },
  viewRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  flex: { flex: 1 },
  scroll: { paddingBottom: t.spacing.xxxl },
}));
