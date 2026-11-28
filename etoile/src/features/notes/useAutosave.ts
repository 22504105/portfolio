import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { createAutosaver, type AutosaveStatus, type Autosaver } from '@/domain/autosave';

/**
 * Autosave for editors (SPEC §12.2): debounced ~800 ms writes, plus an immediate save when the
 * screen loses focus, the app goes to background, or the screen unmounts — so leaving a note never
 * loses text. `save` always receives the latest value. The autosaver is created on first use; refs
 * are only touched in callbacks and effects, never during render (React Compiler rule).
 */
export function useAutosave<T>(save: (value: T) => void, delay = 800) {
  const saveRef = useRef(save);
  const saverRef = useRef<Autosaver<T> | null>(null);
  const [status, setStatus] = useState<AutosaveStatus>('idle');

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const change = useCallback(
    (value: T) => {
      if (!saverRef.current) {
        saverRef.current = createAutosaver<T>({
          save: (v) => saveRef.current(v),
          delay,
          onStatus: setStatus,
        });
      }
      saverRef.current.change(value);
    },
    [delay],
  );
  const flush = useCallback(() => saverRef.current?.flush(), []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') saverRef.current?.flush();
    });
    return () => {
      sub.remove();
      saverRef.current?.dispose();
    };
  }, []);

  useFocusEffect(useCallback(() => () => saverRef.current?.flush(), []));

  return { change, flush, status };
}
