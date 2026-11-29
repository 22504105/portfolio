import { z } from 'zod';

import { CATEGORY_SCOPES } from '@/db/schema/core';
import { HABIT_FREQUENCY, HABIT_TRACKING } from '@/db/schema/progress';
import { PRIORITIES, TASK_STATUSES } from '@/db/schema/planner';
import { isDay } from '@/domain/dates';

/**
 * Zod schemas shared by forms (Phase 1c) and repositories (SPEC §4). Repositories parse every
 * input, so invalid data never reaches SQLite even if a form forgets a check.
 */

export const dayString = z.string().refine(isDay, { message: 'Expected a YYYY-MM-DD date' });
const isoTimestamp = z.iso.datetime({ offset: true });
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:MM');
const title = z.string().trim().min(1, 'Required').max(500);
const optionalText = z.string().max(20_000).nullish();
const id = z.string().min(1);

export const profilePatchSchema = z
  .object({ displayName: z.string().trim().max(80), avatarAttachmentId: id.nullish() })
  .partial();
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

export const LANGUAGES = ['en', 'ru'] as const;
export const THEMES = ['system', 'light', 'dark'] as const;

export const preferencesPatchSchema = z
  .object({
    language: z.enum(LANGUAGES).nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/, 'ISO 4217 code'),
    dateFormat: z.string().max(20),
    timeFormat: z.enum(['24h', '12h']),
    weekStart: z.number().int().min(0).max(6),
    timezoneMode: z.enum(['device', 'fixed']),
    fixedTimezone: z.string().max(64).nullable(),
    plannerStart: hhmm,
    plannerEnd: hhmm,
    defaultEventMinutes: z
      .number()
      .int()
      .min(5)
      .max(24 * 60),
    defaultTaskPriority: z.enum(PRIORITIES),
    defaultReminders: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(60 * 24 * 30),
      )
      .max(10),
    theme: z.enum(THEMES),
    dashboardLayout: z.array(z.object({ section: z.string(), hidden: z.boolean() })).max(20),
    hideAmounts: z.boolean(),
    hideJournalPreviews: z.boolean(),
    appLock: z.boolean(),
    journalLock: z.boolean(),
    financeLock: z.boolean(),
    lockTimeout: z
      .number()
      .int()
      .min(0)
      .max(24 * 3600),
    quietHoursStart: hhmm.nullable(),
    quietHoursEnd: hhmm.nullable(),
    notificationPrivacy: z.boolean(),
    interests: z.array(z.string().max(40)).max(20),
    onboardedAt: isoTimestamp.nullable(),
  })
  .partial()
  .refine((p) => !p.plannerStart || !p.plannerEnd || p.plannerStart < p.plannerEnd, {
    message: 'Planner start must be before planner end',
    path: ['plannerEnd'],
  });
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

export const categoryInputSchema = z.object({
  scope: z.enum(CATEGORY_SCOPES),
  name: z.string().trim().min(1).max(60),
  color: z.string().max(20).nullish(),
  icon: z.string().max(40).nullish(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export const categoryPatchSchema = categoryInputSchema.omit({ scope: true }).partial();

const taskBase = z.object({
  title,
  description: optionalText,
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  date: dayString.nullish(),
  startAt: isoTimestamp.nullish(),
  endAt: isoTimestamp.nullish(),
  durationMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullish(),
  projectId: id.nullish(),
  goalId: id.nullish(),
  goalMilestoneId: id.nullish(),
  categoryId: id.nullish(),
  seriesId: id.nullish(),
  rrule: z.string().max(500).nullish(),
  sortOrder: z.number().int().optional(),
});
export const taskInputSchema = taskBase
  .refine((t) => !t.startAt || !t.endAt || t.startAt < t.endAt, {
    message: 'End must be after start',
    path: ['endAt'],
  })
  .refine((t) => !t.startAt || t.date, {
    message: 'A timed task needs a date',
    path: ['date'],
  });
export type TaskInput = z.infer<typeof taskInputSchema>;
export const taskPatchSchema = taskBase.partial();
export type TaskPatch = z.infer<typeof taskPatchSchema>;

const habitBase = z.object({
  name: z.string().trim().min(1).max(120),
  icon: z.string().max(40).nullish(),
  color: z.string().max(20).nullish(),
  categoryId: id.nullish(),
  trackingType: z.enum(HABIT_TRACKING).default('done'),
  targetQuantity: z.number().int().min(1).max(100_000).nullish(),
  unit: z.string().max(20).nullish(),
  frequencyType: z.enum(HABIT_FREQUENCY).default('daily'),
  weekdays: z.number().int().min(1).max(127).nullish(),
  timesPerWeek: z.number().int().min(1).max(7).nullish(),
  reminderTime: hhmm.nullish(),
  startDate: dayString,
});
export const habitInputSchema = habitBase
  .refine((h) => h.trackingType === 'done' || (h.targetQuantity ?? 0) > 0, {
    message: 'Count and duration habits need a target',
    path: ['targetQuantity'],
  })
  .refine((h) => h.frequencyType !== 'weekdays' || (h.weekdays ?? 0) > 0, {
    message: 'Pick at least one weekday',
    path: ['weekdays'],
  })
  .refine((h) => h.frequencyType !== 'times_per_week' || (h.timesPerWeek ?? 0) > 0, {
    message: 'Pick how many times per week',
    path: ['timesPerWeek'],
  });
export type HabitInput = z.input<typeof habitInputSchema>;
// Defaults are dropped for patches so an update never resets unspecified fields.
export const habitPatchSchema = habitBase
  .extend({
    trackingType: z.enum(HABIT_TRACKING),
    frequencyType: z.enum(HABIT_FREQUENCY),
  })
  .partial();
export type HabitPatch = z.input<typeof habitPatchSchema>;

export const habitLogInputSchema = z.object({
  habitId: id,
  logDate: dayString,
  quantity: z.number().int().min(1).max(100_000),
});
export type HabitLogInput = z.infer<typeof habitLogInputSchema>;

/*
 * Form schemas (Phase 1c). They validate what the user typed; the mapping functions in
 * src/features/{tasks,habits} turn the values into repository input, which the repository parses
 * again with the schemas above. The title, day and time rules are the same objects.
 */

export const TASK_DATE_MODES = ['today', 'tomorrow', 'pick', 'inbox'] as const;

export const taskFormSchema = z
  .object({
    title,
    dateMode: z.enum(TASK_DATE_MODES),
    pickedDate: dayString.nullable(),
    time: hhmm.nullable(),
    durationMinutes: z
      .number()
      .int()
      .min(1)
      .max(24 * 60)
      .nullable(),
    priority: z.enum(PRIORITIES),
    categoryId: id.nullable(),
    description: z.string().max(20_000),
    rrule: z.string().max(500).nullable(),
    projectId: id.nullable(),
  })
  .refine((v) => v.dateMode !== 'pick' || v.pickedDate !== null, {
    message: 'Pick a date',
    path: ['pickedDate'],
  })
  .refine((v) => v.time === null || v.dateMode !== 'inbox', {
    message: 'A timed task needs a date',
    path: ['time'],
  })
  .refine((v) => v.rrule === null || v.dateMode !== 'inbox', {
    message: 'A repeating task needs a date',
    path: ['rrule'],
  });
export type TaskFormValues = z.infer<typeof taskFormSchema>;

export const habitFormSchema = z
  .object({
    name: habitBase.shape.name,
    icon: z.string().max(40).nullable(),
    color: z.string().max(20).nullable(),
    categoryId: id.nullable(),
    trackingType: z.enum(HABIT_TRACKING),
    /** Typed text; parsed to an integer for count / duration. */
    target: z.string().max(6),
    unit: z.string().trim().max(20),
    frequencyType: z.enum(HABIT_FREQUENCY),
    weekdays: z.number().int().min(0).max(127),
    timesPerWeek: z.number().int().min(1).max(7),
    startDate: dayString,
    /** Daily reminder time, or null (SPEC §13.2, §16). */
    reminderTime: hhmm.nullable(),
  })
  .refine(
    (v) => v.trackingType === 'done' || (/^\d+$/.test(v.target.trim()) && Number(v.target) >= 1),
    { message: 'Target required', path: ['target'] },
  )
  .refine((v) => v.frequencyType !== 'weekdays' || v.weekdays > 0, {
    message: 'Pick a weekday',
    path: ['weekdays'],
  });
export type HabitFormValues = z.infer<typeof habitFormSchema>;

/* Phase 2: subtasks, events, reflections. */

export const subtaskInputSchema = z.object({
  taskId: id,
  title: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().optional(),
});
export type SubtaskInput = z.infer<typeof subtaskInputSchema>;

const ianaZone = z.string().min(1).max(64);

const eventBase = z.object({
  title,
  description: optionalText,
  location: z.string().max(500).nullish(),
  allDay: z.boolean().default(false),
  startAt: isoTimestamp,
  endAt: isoTimestamp,
  timezone: ianaZone,
  categoryId: id.nullish(),
  color: z.string().max(20).nullish(),
  rrule: z.string().max(500).nullish(),
});
export const eventInputSchema = eventBase.refine((e) => e.startAt <= e.endAt, {
  message: 'End must not be before start',
  path: ['endAt'],
});
export type EventInput = z.input<typeof eventInputSchema>;
export const eventPatchSchema = eventBase.extend({ allDay: z.boolean() }).partial();
export type EventPatch = z.input<typeof eventPatchSchema>;

export const occurrencePatchSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    startAt: isoTimestamp,
    endAt: isoTimestamp,
    location: z.string().max(500).nullable(),
    description: z.string().max(20_000).nullable(),
  })
  .partial();
export type OccurrencePatch = z.infer<typeof occurrencePatchSchema>;

const scale = z.number().int().min(1).max(5).nullish();
const reflectionText = z.string().max(5_000).nullish();
export const reflectionInputSchema = z.object({
  mood: scale,
  energy: scale,
  achievements: reflectionText,
  challenges: reflectionText,
  gratitude: reflectionText,
  notes: reflectionText,
});
export type ReflectionInput = z.infer<typeof reflectionInputSchema>;

export const eventFormSchema = z
  .object({
    title,
    allDay: z.boolean(),
    startDay: dayString,
    startTime: hhmm,
    endDay: dayString,
    endTime: hhmm,
    location: z.string().max(500),
    description: z.string().max(20_000),
    categoryId: id.nullable(),
    rrule: z.string().max(500).nullable(),
  })
  .refine(
    (v) =>
      v.allDay
        ? v.endDay >= v.startDay
        : `${v.endDay}T${v.endTime}` >= `${v.startDay}T${v.startTime}`,
    { message: 'End must not be before start', path: ['endTime'] },
  );
export type EventFormValues = z.infer<typeof eventFormSchema>;

/* Phase 3: Studio. */

const body = z.string().max(200_000);

export const projectInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: optionalText,
  categoryId: id.nullish(),
  color: z.string().max(20).nullish(),
  coverAttachmentId: id.nullish(),
  startDate: dayString.nullish(),
  deadline: dayString.nullish(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(['planned', 'in_progress', 'on_hold', 'completed', 'archived']).optional(),
  progressMethod: z.enum(['tasks', 'milestones']).optional(),
  sortOrder: z.number().int().optional(),
});
export type ProjectInput = z.infer<typeof projectInputSchema>;
export const projectPatchSchema = projectInputSchema.partial();

export const milestoneInputSchema = z.object({
  projectId: id,
  title: z.string().trim().min(1).max(300),
  dueDate: dayString.nullish(),
  sortOrder: z.number().int().optional(),
});
export type MilestoneInput = z.infer<typeof milestoneInputSchema>;

export const noteInputSchema = z.object({
  title: z.string().max(300).default(''),
  bodyMd: body.default(''),
  projectId: id.nullish(),
  categoryId: id.nullish(),
  pinned: z.boolean().optional(),
});
export type NoteInput = z.input<typeof noteInputSchema>;
export const notePatchSchema = z
  .object({
    title: z.string().max(300),
    bodyMd: body,
    projectId: id.nullable(),
    categoryId: id.nullable(),
    pinned: z.boolean(),
  })
  .partial();
export type NotePatch = z.infer<typeof notePatchSchema>;

export const journalInputSchema = z.object({
  title: z.string().max(300).default(''),
  entryDate: dayString,
  mood: z.number().int().min(1).max(5).nullish(),
  bodyMd: body.default(''),
});
export type JournalInput = z.input<typeof journalInputSchema>;
export const journalPatchSchema = z
  .object({
    title: z.string().max(300),
    entryDate: dayString,
    mood: z.number().int().min(1).max(5).nullable(),
    bodyMd: body,
  })
  .partial();
export type JournalPatch = z.infer<typeof journalPatchSchema>;

export const IDEA_TYPE_VALUES = [
  'design',
  'fashion',
  'music',
  'acting',
  'content',
  'personal',
] as const;
export const ideaInputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  body: z.string().max(5_000).nullish(),
  ideaType: z.enum(IDEA_TYPE_VALUES).nullish(),
});
export type IdeaInput = z.infer<typeof ideaInputSchema>;
export const ideaPatchSchema = ideaInputSchema.partial();

export const tagNameSchema = z.string().trim().min(1).max(40);

export const ATTACHMENT_ENTITIES = ['note', 'journal_entry', 'project'] as const;
export const attachmentInputSchema = z.object({
  entityType: z.enum(ATTACHMENT_ENTITIES),
  entityId: id,
  localUri: z.string().min(1).max(2_000),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().min(0).nullish(),
  width: z.number().int().min(0).nullish(),
  height: z.number().int().min(0).nullish(),
});
export type AttachmentInput = z.infer<typeof attachmentInputSchema>;

/* Phase 4: goals and habit pauses. */

export const GOAL_CATEGORY_VALUES = [
  'personal',
  'professional',
  'academic',
  'creative',
  'financial',
  'wellness',
] as const;

export const goalInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: optionalText,
  category: z.enum(GOAL_CATEGORY_VALUES).optional(),
  startDate: dayString.nullish(),
  targetDate: dayString.nullish(),
  motivation: z.string().max(5_000).nullish(),
  progressMethod: z.enum(['manual', 'numeric', 'milestones']).optional(),
  manualPercent: z.number().int().min(0).max(100).nullish(),
  currentValue: z.number().min(0).max(1e12).nullish(),
  targetValue: z.number().positive().max(1e12).nullish(),
  unit: z.string().max(30).nullish(),
});
export type GoalInput = z.infer<typeof goalInputSchema>;
export const goalPatchSchema = goalInputSchema.partial();

export const goalMilestoneInputSchema = z.object({
  goalId: id,
  title: z.string().trim().min(1).max(300),
  sortOrder: z.number().int().optional(),
});
export type GoalMilestoneInput = z.infer<typeof goalMilestoneInputSchema>;

/* Phase 5: finance (SPEC §5.6, §14). Amounts are positive integer minor units. */

const minorAmount = z.number().int().positive().max(999_999_999_999);
const currencyCode = z.string().regex(/^[A-Z]{3}$/, 'ISO 4217 code');
export const PAYMENT_METHOD_VALUES = ['cash', 'card', 'bank_transfer', 'other'] as const;

export const transactionInputSchema = z.object({
  kind: z.enum(['income', 'expense']),
  amountMinor: minorAmount,
  currency: currencyCode,
  occurredOn: dayString,
  categoryId: id.nullish(),
  description: z.string().trim().max(500).nullish(),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES).nullish(),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;
export const transactionPatchSchema = transactionInputSchema.partial();

export const recurringInputSchema = transactionInputSchema
  .omit({ occurredOn: true })
  .extend({ rrule: z.string().min(1).max(200), startDate: dayString });
export type RecurringInput = z.infer<typeof recurringInputSchema>;

export const budgetInputSchema = z.object({
  categoryId: id.nullable(),
  amountMinor: minorAmount,
  currency: currencyCode,
  startMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'YYYY-MM'),
});
export type BudgetInput = z.infer<typeof budgetInputSchema>;

export const savingsGoalInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  targetMinor: minorAmount,
  currency: currencyCode,
  deadline: dayString.nullish(),
  goalId: id.nullish(),
});
export type SavingsGoalInput = z.infer<typeof savingsGoalInputSchema>;

export const savingsEntryInputSchema = z.object({
  savingsGoalId: id,
  kind: z.enum(['contribution', 'withdrawal']),
  amountMinor: minorAmount,
  occurredOn: dayString,
  note: z.string().trim().max(500).nullish(),
});
export type SavingsEntryInput = z.infer<typeof savingsEntryInputSchema>;
