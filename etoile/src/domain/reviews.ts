import { addMonths } from './calendar';
import { addDays, startOfWeek, type Day } from './dates';

/**
 * Reviews (SPEC §13.3): daily, weekly and monthly summaries built only from stored records — no
 * invented "productivity score". This file holds the period arithmetic and the small pure
 * aggregations; the screen gathers the records through repositories.
 */
export type PeriodKind = 'day' | 'week' | 'month';

export function periodRange(
  kind: PeriodKind,
  anchor: Day,
  weekStart: number,
): { from: Day; to: Day } {
  if (kind === 'day') return { from: anchor, to: anchor };
  if (kind === 'week') {
    const from = startOfWeek(anchor, weekStart);
    return { from, to: addDays(from, 6) };
  }
  const from = `${anchor.slice(0, 7)}-01`;
  return { from, to: addDays(addMonths(anchor, 1), -1) };
}

/** The anchor of the previous (-1) or next (+1) period. */
export function shiftPeriod(kind: PeriodKind, anchor: Day, n: number): Day {
  if (kind === 'day') return addDays(anchor, n);
  if (kind === 'week') return addDays(anchor, 7 * n);
  return addMonths(anchor, n);
}

/** True when the period has started after `today` (nothing to review yet). */
export function isFuturePeriod(range: { from: Day }, today: Day): boolean {
  return range.from > today;
}

export type MoodSummary = { average: number; count: number; energy: number | null } | null;

/** Average mood (and energy) of the period's reflections; null when none recorded a mood. */
export function moodSummary(
  reflections: readonly { mood: number | null; energy: number | null }[],
): MoodSummary {
  const moods = reflections.map((r) => r.mood).filter((m): m is number => m !== null);
  if (!moods.length) return null;
  const energies = reflections.map((r) => r.energy).filter((e): e is number => e !== null);
  return {
    average: moods.reduce((a, b) => a + b, 0) / moods.length,
    count: moods.length,
    energy: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null,
  };
}

/** Sum of completed / scheduled habit occurrences across habits (null rates are skipped). */
export function combinedRate(
  rates: readonly ({ completed: number; scheduled: number } | null)[],
): { completed: number; scheduled: number; ratio: number } | null {
  let completed = 0;
  let scheduled = 0;
  for (const r of rates) {
    if (!r) continue;
    completed += r.completed;
    scheduled += r.scheduled;
  }
  return scheduled === 0 ? null : { completed, scheduled, ratio: completed / scheduled };
}
