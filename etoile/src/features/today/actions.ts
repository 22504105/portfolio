import type { ToastOptions } from '@/components/ui';
import type { Habit, Repositories, Task } from '@/db/repositories';
import type { Day } from '@/domain/dates';
import { t } from '@/i18n';

export type Feedback = { success: () => void; selection: () => void };

/**
 * Today's write actions (SPEC §10): complete / reopen a task and toggle or log a habit, each with
 * haptic feedback and, where it changes state in one tap, an Undo toast. Pure wiring over the
 * repositories, so it is tested against a real SQLite database.
 */
export function createTodayActions(deps: {
  repos: Repositories;
  toast: (options: ToastOptions) => void;
  feedback: Feedback;
  day: Day;
}) {
  const { repos, toast, feedback, day } = deps;

  const setTaskDone = (task: Pick<Task, 'id'>, done: boolean) => {
    if (done) {
      // A recurring task creates its next occurrence; Undo removes it again.
      const { nextId } = repos.tasks.complete(task.id);
      feedback.success();
      toast({
        message: t('today.taskCompleted'),
        onUndo: () => repos.tasks.reopen(task.id, nextId),
      });
    } else {
      repos.tasks.reopen(task.id);
      feedback.selection();
      toast({ message: t('today.taskReopened'), onUndo: () => repos.tasks.complete(task.id) });
    }
  };

  /** One-tap toggle for "done" habits, with Undo. */
  const toggleHabit = (habit: Pick<Habit, 'id' | 'name'>, done: boolean) => {
    if (done) {
      repos.habitLogs.clear(habit.id, day);
      feedback.selection();
      toast({
        message: t('today.habitCleared', { name: habit.name }),
        onUndo: () => repos.habitLogs.set({ habitId: habit.id, logDate: day, quantity: 1 }),
      });
    } else {
      repos.habitLogs.set({ habitId: habit.id, logDate: day, quantity: 1 });
      feedback.success();
      toast({
        message: t('today.habitDone', { name: habit.name }),
        onUndo: () => repos.habitLogs.clear(habit.id, day),
      });
    }
  };

  /** Stores a quantity for count / duration habits; 0 removes the day's log. */
  const setHabitQuantity = (habit: Pick<Habit, 'id'>, quantity: number) => {
    if (quantity <= 0) repos.habitLogs.clear(habit.id, day);
    else repos.habitLogs.set({ habitId: habit.id, logDate: day, quantity });
    feedback.selection();
  };

  return { setTaskDone, toggleHabit, setHabitQuantity };
}
