import { Pressable, View } from 'react-native';

import { EntityMarker, Text } from '@/components/ui';
import type { DayAgenda } from '@/domain/agenda';
import { formatClock, isoToHhmm } from '@/domain/time';
import { currentLocale, t } from '@/i18n';
import { makeStyles } from '@/theme';

import { openEntry, openTask } from './format';

/**
 * A day's items as a list (month view agenda): all-day events, timed items in time order, untimed
 * tasks and deadlines — each with its marker shape.
 */
export function AgendaList({
  agenda,
  timeFormat,
}: {
  agenda: DayAgenda | undefined;
  timeFormat: '24h' | '12h';
}) {
  const styles = useStyles();
  if (!agenda) return null;
  const empty =
    !agenda.allDay.length &&
    !agenda.timed.length &&
    !agenda.untimed.length &&
    !agenda.deadlines.length;
  if (empty) {
    return (
      <Text variant="body" color="textSecondary" align="center" style={styles.empty}>
        {t('calendar.emptyDay')}
      </Text>
    );
  }
  const clock = (iso: string) => formatClock(isoToHhmm(iso), timeFormat, currentLocale());

  return (
    <View testID="agenda-list">
      {agenda.allDay.map((e) => (
        <Row
          key={e.key}
          marker="event"
          title={e.title}
          subtitle={e.subtitle}
          trailing={t('calendar.allDay')}
          onPress={() => openEntry(e)}
        />
      ))}
      {agenda.timed.map((e) => (
        <Row
          key={e.key}
          marker={e.kind === 'event' ? 'event' : 'task'}
          title={e.title}
          subtitle={e.kind === 'event' ? e.subtitle : null}
          trailing={clock(e.startAt)}
          done={e.kind === 'task' && e.done}
          onPress={() => openEntry(e)}
        />
      ))}
      {agenda.untimed.map((task) => (
        <Row
          key={task.id}
          marker="task"
          title={task.title}
          done={task.status === 'completed'}
          onPress={() => openTask(task.id)}
        />
      ))}
      {agenda.deadlines.map((d) => (
        <Row
          key={`${d.kind}:${d.id}`}
          marker={d.kind === 'project' ? 'projectDeadline' : 'goalDeadline'}
          title={d.title}
          subtitle={t(d.kind === 'project' ? 'calendar.projectDeadline' : 'calendar.goalDeadline')}
        />
      ))}
    </View>
  );
}

function Row({
  marker,
  title,
  subtitle,
  trailing,
  done,
  onPress,
}: {
  marker: 'event' | 'task' | 'projectDeadline' | 'goalDeadline';
  title: string;
  subtitle?: string | null;
  trailing?: string;
  done?: boolean;
  onPress?: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.marker}>
        <EntityMarker kind={marker} size={10} />
      </View>
      <View style={styles.text}>
        <Text
          variant="bodyStrong"
          numberOfLines={2}
          color={done ? 'textSecondary' : 'text'}
          style={done ? styles.done : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="label" color="textSecondary" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? (
        <Text variant="numeric" color="textSecondary">
          {trailing}
        </Text>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  empty: { paddingVertical: t.spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.spacing.sm,
    paddingVertical: t.spacing.sm,
    minHeight: t.touchTarget,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  marker: { paddingTop: 7 },
  text: { flex: 1, gap: 2 },
  done: { textDecorationLine: 'line-through' },
}));
