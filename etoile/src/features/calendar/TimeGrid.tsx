import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/ui';
import type { DayAgenda, TimedEntry } from '@/domain/agenda';
import { layoutDay, nowMinute } from '@/domain/calendar';
import type { Day } from '@/domain/dates';
import { formatClock } from '@/domain/time';
import { currentLocale } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

export const TIME_COLUMN = 36;

type Props = {
  days: Day[];
  agendas: Map<Day, DayAgenda>;
  timeZone: string;
  /** Visible grid in minutes since midnight (planner hours). */
  gridStart: number;
  gridEnd: number;
  /** Week: titles only, one line. Day: title, subtitle and time. */
  compact: boolean;
  timeFormat: '24h' | '12h';
  now: Date;
  /** Minute to scroll to on first render (week: 08:00, day: around now). */
  initialMinute: number;
  onPressEntry: (entry: TimedEntry) => void;
  onPressSlot: (day: Day, minute: number) => void;
  /** Let the grid fill the parent and scroll itself (week) or grow with its content (day). */
  scroll?: boolean;
  /** Rendered above / below the grid inside its scroll view (day view). */
  header?: React.ReactNode;
  footer?: React.ReactNode;
  testID?: string;
};

/**
 * Time grid for the week and day views (SPEC §11.1): 1 hour = 60 dp × font scale, hairline on every
 * full hour with its label centred on it, overlapping items side by side, items clipped to the day,
 * current-time line on today. Events: blush fill + rosewood edge; tasks: misty fill + text edge.
 */
export function TimeGrid({
  days,
  agendas,
  timeZone,
  gridStart,
  gridEnd,
  compact,
  timeFormat,
  now,
  initialMinute,
  onPressEntry,
  onPressSlot,
  scroll = true,
  header,
  footer,
  testID,
}: Props) {
  const styles = useStyles();
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const hour = 60 * Math.max(1, fontScale);
  const px = (minutes: number) => (minutes / 60) * hour;
  const height = px(gridEnd - gridStart);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const headerHeight = useRef(0);
  const firstHour = Math.ceil(gridStart / 60);
  const lastHour = Math.floor(gridEnd / 60);
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);

  useEffect(() => {
    const y = headerHeight.current + px(Math.max(0, initialMinute - gridStart));
    const timer = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(timer);
    // Only on mount / when the visible days change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.join(',')]);

  const grid = (
    <View style={[styles.grid, { height: height + theme.spacing.md }]}>
      {hours.map((h) => (
        <View
          key={h}
          style={[styles.hourRow, { top: px(h * 60 - gridStart) }]}
          pointerEvents="none">
          <Text variant="caption" color="textSecondary" style={styles.hourLabel} numberOfLines={1}>
            {`${String(h).padStart(2, '0')}:00`}
          </Text>
          <View style={styles.hourLine} />
        </View>
      ))}
      <View style={styles.columns}>
        {days.map((day) => {
          const agenda = agendas.get(day);
          const placed = layoutDay(agenda?.timed ?? [], day, timeZone, gridStart, gridEnd);
          const nowAt = nowMinute(day, now, timeZone);
          return (
            <Pressable
              key={day}
              style={[styles.column, nowAt !== null && compact && styles.todayColumn]}
              onPress={(e) => {
                const minute = gridStart + (e.nativeEvent.locationY / hour) * 60;
                onPressSlot(day, Math.floor(minute / 30) * 30);
              }}
              accessible={false}
              testID={`grid-column-${day}`}>
              {placed.map((p) => {
                const entry = p.item;
                const top = px(p.top);
                const h = px(p.height);
                const isEvent = entry.kind === 'event';
                const time = `${formatClock(clock(entry.startAt), timeFormat, currentLocale())}`;
                return (
                  <Pressable
                    key={entry.key}
                    onPress={() => onPressEntry(entry)}
                    accessibilityRole="button"
                    accessibilityLabel={`${entry.title}, ${time}`}
                    testID={`grid-entry-${entry.key}`}
                    style={[
                      styles.block,
                      isEvent ? styles.eventBlock : styles.taskBlock,
                      {
                        top,
                        height: h - 1,
                        left: `${(p.column / p.columns) * 100}%`,
                        width: `${100 / p.columns}%`,
                      },
                    ]}>
                    {!isEvent ? <View style={styles.taskFill} pointerEvents="none" /> : null}
                    {h >= 18 ? (
                      <View style={styles.blockText}>
                        <Text
                          variant={compact ? 'micro' : 'label'}
                          numberOfLines={compact ? 1 : Math.max(1, Math.floor(h / 22))}
                          ellipsizeMode="tail"
                          style={entry.kind === 'task' && entry.done ? styles.done : undefined}>
                          {entry.title}
                        </Text>
                        {!compact && h >= 44 ? (
                          <Text variant="caption" color="textSecondary" numberOfLines={1}>
                            {entry.kind === 'event' && entry.subtitle
                              ? `${time} · ${entry.subtitle}`
                              : time}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
              {nowAt !== null && nowAt >= gridStart && nowAt <= gridEnd ? (
                <View style={[styles.nowLine, { top: px(nowAt - gridStart) }]} pointerEvents="none">
                  <View style={styles.nowDot} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (!scroll) {
    return (
      <View testID={testID}>
        {header}
        {grid}
        {footer}
      </View>
    );
  }
  return (
    <ScrollView
      ref={scrollRef}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={footer ? styles.scrollContent : undefined}
      testID={testID}>
      {header ? (
        <View onLayout={(e) => (headerHeight.current = e.nativeEvent.layout.height)}>{header}</View>
      ) : null}
      {grid}
      {footer}
    </ScrollView>
  );
}

function clock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const useStyles = makeStyles((t) => ({
  grid: { position: 'relative', marginTop: t.spacing.xs },
  scrollContent: { paddingBottom: t.spacing.xxxl },
  hourRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    height: 16,
    marginTop: -8,
  },
  hourLabel: { width: TIME_COLUMN, fontVariant: ['tabular-nums'] },
  hourLine: { flex: 1, height: t.borderWidth.hairline, backgroundColor: t.colors.border },
  columns: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: TIME_COLUMN,
    right: 0,
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    borderLeftWidth: t.borderWidth.hairline,
    borderLeftColor: t.colors.border,
  },
  todayColumn: { backgroundColor: t.colors.surfaceAlt },
  block: {
    position: 'absolute',
    borderLeftWidth: t.borderWidth.accent,
    borderRadius: t.radius.sm,
    overflow: 'hidden',
    paddingHorizontal: 3,
    paddingVertical: 2,
  },
  eventBlock: { backgroundColor: t.colors.blush, borderLeftColor: t.colors.rosewood },
  taskBlock: { borderLeftColor: t.colors.text },
  taskFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: t.colors.misty,
    opacity: 0.45,
  },
  blockText: { gap: 1 },
  done: { textDecorationLine: 'line-through' },
  nowLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    marginTop: -1,
    backgroundColor: t.colors.primary,
  },
  nowDot: {
    position: 'absolute',
    left: -4,
    top: -3,
    width: 8,
    height: 8,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.primary,
  },
}));
