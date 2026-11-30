import { useState } from 'react';
import { View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import {
  Chip,
  EditorialHeader,
  ProgressRing,
  SectionHeader,
  Skeleton,
  Text,
} from '@/components/ui';
import type { Habit } from '@/db/repositories';
import { dayPart, frenchEyebrow } from '@/domain/greeting';
import { currentLocale, t } from '@/i18n';
import { makeStyles } from '@/theme';

import { HabitLogSheet } from './HabitLogSheet';
import {
  HabitsSection,
  ScheduleSection,
  TasksSection,
  QuickNoteSection,
  UpcomingSection,
} from './sections';
import { useToday } from './useToday';
import { resolveLayout } from '@/domain/dashboard';
import { GlanceSection } from '@/features/finance/GlanceSection';
import { SectionGate } from '@/features/lock/LockProvider';

/**
 * Today (SPEC §10): a magazine page for the day on real local data — schedule, tasks, habits (long
 * press opens the habit's statistics), upcoming project and goal deadlines (tap to open) and the
 * quick note and the month at a glance (finance).
 */
export function TodayScreen() {
  const styles = useStyles();
  const today = useToday();
  const [logging, setLogging] = useState<{ habit: Habit; initial: number } | null>(null);

  const part = dayPart(today.now.getHours());
  const date = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(today.now);
  const headline = today.name
    ? t(`greeting.${part}Name`, { name: today.name })
    : t(`greeting.${part}`);

  const data = today.data;
  const isBlank =
    !!data &&
    data.schedule.length === 0 &&
    data.tasks.length === 0 &&
    data.dueHabits.length === 0 &&
    today.events.length === 0 &&
    today.allDayEvents.length === 0;
  const doneParts = data
    ? [
        data.tasksDone ? t('count.tasks', { count: data.tasksDone }) : null,
        data.habitsDone ? t('count.habits', { count: data.habitsDone }) : null,
      ].filter((x): x is string => x !== null)
    : [];

  return (
    <Screen header={<AppHeader />} testID="screen-today">
      <View style={styles.top}>
        <EditorialHeader
          eyebrow={t(`greeting.${frenchEyebrow(part)}`)}
          headline={headline}
          subtitle={date.charAt(0).toUpperCase() + date.slice(1)}
          quote={isBlank ? t('today.quoteEmpty') : t('today.quote')}
          action={
            data?.completion ? (
              <ProgressRing
                done={data.completion.done}
                total={data.completion.planned}
                size={56}
                testID="today-ring"
              />
            ) : undefined
          }
          testID="today-greeting"
        />
        {doneParts.length ? (
          <Chip
            label={`✦ ${t('today.completedToday', { list: doneParts.join(' · ') })}`}
            tone="blush"
            testID="today-summary"
          />
        ) : null}
      </View>

      {!data || !today.preferences ? (
        <View style={styles.loading} testID="today-loading">
          <Skeleton width="40%" />
          <Skeleton />
          <Skeleton width="80%" />
        </View>
      ) : (
        <>
          {resolveLayout(today.preferences.dashboardLayout)
            .filter((item) => !item.hidden)
            .map((item) => {
              switch (item.section) {
                case 'schedule':
                  return (
                    <ScheduleSection
                      key="schedule"
                      tasks={data.schedule}
                      events={today.events}
                      allDay={today.allDayEvents}
                      timeFormat={today.preferences!.timeFormat as '24h' | '12h'}
                      onToggle={today.setTaskDone}
                      categoryName={today.categoryName}
                    />
                  );
                case 'tasks':
                  return (
                    <TasksSection
                      key="tasks"
                      tasks={data.tasks}
                      scheduledCount={data.schedule.length}
                      inboxCount={today.inboxCount}
                      onToggle={today.setTaskDone}
                      categoryName={today.categoryName}
                    />
                  );
                case 'habits':
                  return (
                    <HabitsSection
                      key="habits"
                      habits={data.dueHabits}
                      hasAnyHabit={data.dueHabits.length > 0 || today.hasAnyHabit}
                      onToggle={today.toggleHabit}
                      onLog={(entry) =>
                        setLogging({ habit: entry.habit, initial: entry.log?.quantity ?? 0 })
                      }
                    />
                  );
                case 'upcoming':
                  return today.deadlines.length ? (
                    <UpcomingSection key="upcoming" deadlines={today.deadlines} day={today.day} />
                  ) : (
                    <View key="upcoming" style={styles.section} testID="today-upcoming">
                      <SectionHeader title={t('today.upcoming')} />
                      <Text variant="label" color="textSecondary">
                        {t('today.noDeadlines')}
                      </Text>
                    </View>
                  );
                case 'quickNote':
                  return <QuickNoteSection key="quickNote" />;
                case 'glance':
                  return (
                    <SectionGate key="glance" section="finance">
                      <GlanceSection />
                    </SectionGate>
                  );
              }
            })}
        </>
      )}

      <HabitLogSheet
        habit={logging?.habit ?? null}
        initial={logging?.initial ?? 0}
        onSave={today.setHabitQuantity}
        onClose={() => setLogging(null)}
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { gap: t.spacing.md, paddingTop: t.spacing.xs },
  loading: { gap: t.spacing.sm },
  section: { gap: t.spacing.xs },
}));
