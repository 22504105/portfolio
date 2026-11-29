import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EntityMarker, IconButton, SectionHeader, SegmentedControl, Text } from '@/components/ui';
import { deviceTimeZone } from '@/config/timezone';
import { usePreferences } from '@/db/hooks';
import { useRepoQuery } from '@/db/useRepoQuery';
import { dayBounds } from '@/domain/calendar';
import { addDays, localDay } from '@/domain/dates';
import { totalsByCurrency } from '@/domain/finance';
import { completionRate } from '@/domain/habits';
import {
  combinedRate,
  isFuturePeriod,
  moodSummary,
  periodRange,
  shiftPeriod,
  type PeriodKind,
} from '@/domain/reviews';
import { formatDay, longDate } from '@/features/calendar/dateFormat';
import { useMoney } from '@/features/finance/shared';
import { SectionGate } from '@/features/lock/LockProvider';
import { MOODS } from '@/features/journal/JournalEntryScreen';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/**
 * Daily / weekly / monthly review (SPEC §13.3, approved design 21-weekly-review): completed tasks,
 * tasks per project, habit completion, goals achieved, upcoming deadlines and reflections from the
 * period — stored records only, no score — and income / expenses / net per currency.
 */
export function ReviewView() {
  const styles = useStyles();
  const preferences = usePreferences();
  const weekStart = preferences?.weekStart ?? 1;
  const today = localDay(new Date());
  const [kind, setKind] = useState<PeriodKind>('week');
  const [anchor, setAnchor] = useState(today);
  const range = periodRange(kind, anchor, weekStart);
  const zone = deviceTimeZone();
  const { format } = useMoney();

  const data = useRepoQuery(
    [
      'tasks',
      'projects',
      'habits',
      'habit_logs',
      'habit_pauses',
      'goals',
      'daily_reflections',
      'transactions',
    ],
    (r) => {
      const fromIso = new Date(dayBounds(range.from, zone).start).toISOString();
      const toIso = new Date(dayBounds(range.to, zone).end).toISOString();
      const tasks = r.reviews.tasksCompletedBetween(fromIso, toIso);
      const projects = r.projects.list(true);
      const perProject = projects
        .map((p) => ({ project: p, count: tasks.filter((x) => x.projectId === p.id).length }))
        .filter((x) => x.count > 0);
      const habitRows = r.reviews.habitsActiveIn(range.to).map((h) => ({
        habit: h,
        rate: completionRate(
          h,
          r.habitLogs.listForHabit(h.id, range.from, range.to),
          r.habitPauses.list(h.id),
          range.from,
          range.to,
          today,
          weekStart,
        ),
      }));
      const reflections = r.reflections
        .listRecent(400)
        .filter((x) => x.date >= range.from && x.date <= range.to);
      return {
        tasks,
        perProject,
        habitRows: habitRows.filter((h) => h.rate !== null),
        habitRate: combinedRate(habitRows.map((h) => h.rate)),
        goals: r.goals.completedBetween(fromIso, toIso),
        deadlines: r.deadlines.listBetween(today, addDays(today, 7)),
        money: totalsByCurrency(r.transactions.list({ from: range.from, to: range.to }, 10_000)),
        reflections,
        mood: moodSummary(reflections),
      };
    },
    [range.from, range.to, today, weekStart, zone],
  );

  const title =
    kind === 'day'
      ? longDate(range.from)
      : kind === 'week'
        ? `${formatDay(range.from, { day: 'numeric', month: 'short' })} – ${formatDay(range.to, { day: 'numeric', month: 'short' })}`
        : formatDay(range.from, { month: 'long', year: 'numeric' });
  const future = isFuturePeriod(range, today);
  const empty =
    !data.tasks.length &&
    !data.habitRows.length &&
    !data.goals.length &&
    !data.reflections.length &&
    !data.money.length;

  return (
    <View style={styles.root} testID="progress-reviews">
      <SegmentedControl<PeriodKind>
        segments={[
          { value: 'day', label: t('calendar.day') },
          { value: 'week', label: t('calendar.week') },
          { value: 'month', label: t('calendar.month') },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setAnchor(today);
        }}
        accessibilityLabel={t('progress.reviewPeriod')}
        testID="review-kind"
      />
      <View style={styles.nav}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={t('calendar.previous')}
          onPress={() => setAnchor(shiftPeriod(kind, anchor, -1))}
          testID="review-prev"
        />
        <Text variant="title" align="center" style={styles.flex} accessibilityRole="header">
          {title}
        </Text>
        <IconButton
          icon={ChevronRight}
          accessibilityLabel={t('calendar.next')}
          onPress={() => setAnchor(shiftPeriod(kind, anchor, 1))}
          disabled={range.to >= today}
          testID="review-next"
        />
      </View>

      {future || empty ? (
        <Text variant="body" color="textSecondary" align="center" style={styles.empty}>
          {future ? t('progress.reviewFuture') : t('progress.reviewEmpty')}
        </Text>
      ) : (
        <>
          <View style={styles.figures}>
            <Figure value={String(data.tasks.length)} label={t('progress.tasksCompleted')} />
            <Figure
              value={data.habitRate ? `${Math.round(data.habitRate.ratio * 100)}%` : '—'}
              label={t('progress.habitsConsistency')}
              accent
            />
            <Figure value={String(data.goals.length)} label={t('progress.goalsAchieved')} />
          </View>

          {data.perProject.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('studio.projects')} />
              {data.perProject.map(({ project, count }) => (
                <Row key={project.id} label={project.name} value={t('count.tasks', { count })} />
              ))}
            </View>
          ) : null}

          {data.habitRows.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('today.habits')} />
              {data.habitRows.map(({ habit, rate }) => (
                <Row
                  key={habit.id}
                  label={`${rate!.completed >= rate!.scheduled ? '✓ ' : ''}${habit.name}`}
                  value={`${rate!.completed}/${rate!.scheduled}`}
                />
              ))}
            </View>
          ) : null}

          {data.goals.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('progress.goals')} />
              {data.goals.map((g) => (
                <Row key={g.id} label={`✓ ${g.name}`} value={t('progress.completed')} />
              ))}
            </View>
          ) : null}

          {data.tasks.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('progress.completedTasks')} />
              {data.tasks.slice(0, 12).map((task) => (
                <Text key={task.id} variant="label" numberOfLines={1}>
                  ✓ {task.title}
                </Text>
              ))}
              {data.tasks.length > 12 ? (
                <Text variant="caption" color="textSecondary">
                  {t('progress.andMore', { count: data.tasks.length - 12 })}
                </Text>
              ) : null}
            </View>
          ) : null}

          {data.reflections.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('progress.fromReflections')} />
              {data.mood ? (
                <Text variant="label" color="textSecondary">
                  {t('progress.averageMood', {
                    mood: t(`reflection.moods.${MOODS[Math.round(data.mood.average) - 1]}`),
                    count: data.mood.count,
                  })}
                </Text>
              ) : null}
              {data.reflections
                .map((r) => r.achievements || r.gratitude)
                .filter(Boolean)
                .slice(0, 3)
                .map((quote, i) => (
                  <Text key={i} variant="diary" style={styles.quote}>
                    “{quote}”
                  </Text>
                ))}
            </View>
          ) : null}
        </>
      )}

      {data.deadlines.length ? (
        <View style={styles.section}>
          <SectionHeader title={t('today.upcoming')} />
          {data.deadlines.map((d) => (
            <View key={`${d.kind}:${d.id}`} style={styles.row}>
              <EntityMarker kind={d.kind === 'project' ? 'projectDeadline' : 'goalDeadline'} />
              <Text variant="label" style={styles.flex} numberOfLines={1}>
                {d.title}
              </Text>
              <Text variant="caption" color="textSecondary">
                {formatDay(d.date, { day: 'numeric', month: 'short' })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t('progress.money')} />
        <SectionGate section="finance">
          {data.money.length ? (
            data.money.map((m) => (
              <Row
                key={m.currency}
                label={t('progress.moneyLine', {
                  income: format(m.income, m.currency),
                  expense: format(m.expense, m.currency),
                })}
                value={format(m.net, m.currency, { sign: 'always' })}
              />
            ))
          ) : (
            <Text variant="label" color="textSecondary">
              {t('progress.noMoney')}
            </Text>
          )}
        </SectionGate>
      </View>
    </View>
  );
}

function Figure({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${value} ${label}`}>
      <Text variant="headline" color={accent ? 'primary' : 'text'}>
        {value}
      </Text>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text variant="label" style={styles.flex} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="caption" color="textSecondary">
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.lg },
  nav: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  empty: { paddingVertical: t.spacing.lg },
  figures: { flexDirection: 'row', gap: t.spacing.md },
  figure: { flex: 1, gap: 2 },
  section: { gap: t.spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.sm,
    minHeight: 40,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  quote: {
    borderLeftWidth: t.borderWidth.accent,
    borderLeftColor: t.colors.rosewood,
    paddingLeft: t.spacing.sm,
  },
}));
