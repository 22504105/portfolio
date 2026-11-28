import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { createAutosaver, type AutosaveStatus, type Autosaver } from '@/domain/autosave';

/**
 * Autosave for editors (SPEC §12.2): debounced ~800 ms writes, plus an immediate save when the
 * screen loses focus, the app goes to background, or the screen unmounts — so leaving a note never
 * loses text. `save` always receives the latest value.
 */
export function useAutosave<T>(save: (value: T) => void, delay = 800) {
  // A stable holder (not a ref) so the autosaver always calls the latest `save`.
  const [holder] = useState(() => ({ save }));
  useEffect(() => {
    holder.save = save;
  }, [holder, save]);
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [saver] = useState<Autosaver<T>>(() =>
    createAutosaver<T>({ save: (v) => holder.save(v), delay, onStatus: setStatus }),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') saver.flush();
    });
    return () => {
      sub.remove();
      saver.dispose();
    };
  }, [saver]);

  useFocusEffect(useCallback(() => () => saver.flush(), [saver]));

  return { change: saver.change, flush: saver.flush, status };
}
