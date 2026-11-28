import { router } from 'expo-router';
import {
  AlignLeft,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Repeat,
  Tag,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, Chip, EmptyState, EntityMarker, Text, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import type { EditScope } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { expandEvent } from '@/domain/recurrence';
import { formatClock, isoToHhmm } from '@/domain/time';
import { describeRRule } from '@/features/recurrence/RecurrencePicker';
import { currentLocale, t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { ScopeSheet } from './ScopeSheet';

/** Loads an event and the occurrence `occ` (original start), with exceptions applied. */
export function useOccurrence(id: string, occ: string | undefined) {
  return useRepoQuery(
    ['events', 'event_exceptions', 'categories'],
    (repos) => {
      const event = repos.events.get(id);
      if (!event) return null;
      const exceptions = repos.events.listExceptions([id]);
      const original = occ ?? event.startAt;
      const at = Date.parse(original);
      // A window around the original start finds the (possibly moved) occurrence.
      const from = new Date(at - 366 * 86_400_000).toISOString();
      const to = new Date(at + 366 * 86_400_000).toISOString();
      const occurrence =
        expandEvent(event, exceptions, from, to).find(
          (o) => o.originalStartAt === new Date(at).toISOString(),
        ) ?? null;
      const category = event.categoryId
        ? repos.categories.list('event').find((c) => c.id === event.categoryId)
        : undefined;
      return { event, occurrence, category };
    },
    [id, occ],
  );
}

/** Event details (approved design 07-event-details): read view with Edit, Duplicate, Delete. */
export function EventDetailsScreen({ id, occ }: { id: string; occ?: string }) {
  const styles = useStyles();
  const repos = useRepositories();
  const toast = useToast();
  const preferences = usePreferences();
  const data = useOccurrence(id, occ);
  const [scopeOpen, setScopeOpen] = useState(false);
  const timeFormat = (preferences?.timeFormat ?? '24h') as '24h' | '12h';

  if (!data?.occurrence) {
    return (
      <Screen header={<TopBar />} testID="screen-event">
        <EmptyState title={t('events.notFound')} />
      </Screen>
    );
  }
  const { event, occurrence, category } = data;
  const start = new Date(occurrence.startAt);
  const end = new Date(occurrence.endAt);
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  const date = event.allDay
    ? new Intl.DateTimeFormat(currentLocale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(start)
    : new Intl.DateTimeFormat(currentLocale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(start);
  const dateLabel = date.charAt(0).toUpperCase() + date.slice(1);
  const clock = (iso: string) => formatClock(isoToHhmm(iso), timeFormat, currentLocale());
  const time = event.allDay
    ? t('calendar.allDay')
    : `${clock(occurrence.startAt)}–${clock(occurrence.endAt)}  (${duration(minutes)})`;

  const remove = (scope: EditScope) => {
    repos.events.deleteOccurrence(event.id, occurrence.originalStartAt, scope);
    toast({
      message: t('events.deleted'),
      onUndo:
        scope === 'this'
          ? () => repos.events.uncancelOccurrence(event.id, occurrence.originalStartAt)
          : scope === 'all' || !event.rrule
            ? () => repos.events.restore(event.id)
            : () => repos.events.update(event.id, { rrule: event.rrule }),
    });
    if (router.canGoBack()) router.back();
  };

  return (
    <Screen header={<TopBar title={t('tabs.calendar')} />} testID="screen-event">
      <View style={styles.titleRow}>
        <View style={styles.marker}>
          <EntityMarker kind="event" size={12} />
        </View>
        <Text variant="headline" style={styles.flex} accessibilityRole="header">
          {occurrence.title}
        </Text>
      </View>
      <View>
        <Field icon={CalendarIcon} label={t('events.date')} value={dateLabel} />
        <Field icon={Clock} label={t('events.time')} value={time} />
        {occurrence.location ? (
          <Field icon={MapPin} label={t('events.location')} value={occurrence.location} />
        ) : null}
        {occurrence.description ? (
          <Field
            icon={AlignLeft}
            label={t('forms.task.description')}
            value={occurrence.description}
          />
        ) : null}
        {category ? (
          <Field icon={Tag} label={t('forms.task.category')}>
            <Chip label={category.name} tone="blush" />
          </Field>
        ) : null}
        <Field
          icon={Repeat}
          label={t('recurrence.label')}
          value={describeRRule(event.rrule, preferences?.weekStart ?? 1)}
        />
      </View>
      <View style={styles.actions}>
        <Button
          label={t('events.edit')}
          onPress={() =>
            router.push({
              pathname: '/event/[id]/edit',
              params: { id: event.id, occ: occurrence.originalStartAt },
            })
          }
          testID="event-edit"
        />
        <Button
          label={t('tasks.duplicate')}
          variant="secondary"
          onPress={() => {
            repos.events.duplicate(event.id);
            toast({ message: t('events.duplicated') });
          }}
          testID="event-duplicate"
        />
      </View>
      <Button
        label={t('events.delete')}
        variant="destructive"
        onPress={() => (event.rrule ? setScopeOpen(true) : remove('all'))}
        style={styles.center}
        testID="event-delete"
      />
      <ScopeSheet
        open={scopeOpen}
        mode="delete"
        onClose={() => setScopeOpen(false)}
        onChoose={(scope) => {
          setScopeOpen(false);
          remove(scope);
        }}
      />
    </Screen>
  );
}

function duration(minutes: number): string {
  if (minutes < 60) return t('count.minutes', { count: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m
    ? `${t('count.hours', { count: h })} ${t('count.minutes', { count: m })}`
    : t('count.hours', { count: h });
}

function Field({
  icon: Icon,
  label,
  value,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value?: string;
  children?: React.ReactNode;
}) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View style={styles.field} accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
      <Icon size={theme.iconSize.md} color={theme.colors.textSecondary} />
      <View style={styles.flex}>
        <Text variant="eyebrow" color="textSecondary">
          {label}
        </Text>
        {value ? <Text variant="body">{value}</Text> : children}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm },
  marker: { paddingTop: t.spacing.sm },
  flex: { flex: 1, gap: 2 },
  field: {
    flexDirection: 'row',
    gap: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  actions: { flexDirection: 'row', gap: t.spacing.sm, flexWrap: 'wrap' },
  center: { alignSelf: 'center' },
}));
