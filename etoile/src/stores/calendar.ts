import { create } from 'zustand';

import { localDay, type Day } from '@/domain/dates';

/** UI-only calendar state (SPEC §4): current view and selected day survive tab switches. */
export type CalendarView = 'month' | 'week' | 'day';

type CalendarState = {
  view: CalendarView;
  selectedDay: Day;
  setView: (view: CalendarView) => void;
  select: (day: Day) => void;
  /** Opens the day view on a day (month cell, week header, Today). */
  openDay: (day: Day) => void;
};

export const useCalendarStore = create<CalendarState>((set) => ({
  view: 'month',
  selectedDay: localDay(new Date()),
  setView: (view) => set({ view }),
  select: (selectedDay) => set({ selectedDay }),
  openDay: (selectedDay) => set({ selectedDay, view: 'day' }),
}));
