/**
 * Debounced autosave (SPEC §12.2): every change schedules a save after `delay` ms; `flush()` saves
 * at once (screen blur, app to background, unmount). The latest text is always the one saved, a
 * save in flight never drops a newer change, and `flush()` with nothing pending does nothing.
 * Framework-free so it is tested with fake timers.
 */
export type AutosaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export type Autosaver<T> = {
  change: (value: T) => void;
  flush: () => void;
  status: () => AutosaveStatus;
  dispose: () => void;
};

export function createAutosaver<T>(options: {
  save: (value: T) => void;
  delay?: number;
  onStatus?: (status: AutosaveStatus) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}): Autosaver<T> {
  const delay = options.delay ?? 800;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  let pending: { value: T } | null = null;
  let status: AutosaveStatus = 'idle';

  const setStatus = (next: AutosaveStatus) => {
    status = next;
    options.onStatus?.(next);
  };

  const run = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    if (!pending) return;
    const { value } = pending;
    pending = null;
    setStatus('saving');
    try {
      options.save(value);
      // A change made during the save keeps the status pending.
      setStatus(pending ? 'pending' : 'saved');
    } catch {
      // Keep the value so the next change or flush retries it.
      if (!pending) pending = { value };
      setStatus('error');
    }
  };

  return {
    change(value) {
      pending = { value };
      setStatus('pending');
      if (timer !== null) clearTimer(timer);
      timer = setTimer(run, delay);
    },
    flush: run,
    status: () => status,
    dispose() {
      run();
    },
  };
}
