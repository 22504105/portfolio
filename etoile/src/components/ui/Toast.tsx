import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type ToastOptions = {
  message: string;
  /** Shows an "Undo" action; called if the user taps it before the toast hides. */
  onUndo?: () => void;
  /** Any other single action ("Open settings"); ignored when `onUndo` is set. */
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
};

type ToastState = ToastOptions & { id: number };

const ToastContext = createContext<(options: ToastOptions) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

/** Hosts one toast at a time above the tab bar. */
export function ToastProvider({
  children,
  bottomOffset = 0,
}: {
  children: ReactNode;
  bottomOffset?: number;
}) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const nextId = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    nextId.current += 1;
    setToast({ ...options, id: nextId.current });
    AccessibilityInfo.announceForAccessibility(options.message);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <ToastView
          key={toast.id}
          toast={toast}
          bottomOffset={bottomOffset}
          onHide={() => setToast((current) => (current?.id === toast.id ? null : current))}
        />
      ) : null}
    </ToastContext.Provider>
  );
}

export function ToastView({
  toast,
  onHide,
  bottomOffset = 0,
}: {
  toast: ToastOptions;
  onHide: () => void;
  bottomOffset?: number;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const timer = setTimeout(onHide, toast.durationMs ?? 5000);
    return () => clearTimeout(timer);
  }, [onHide, toast.durationMs]);

  return (
    <Animated.View
      entering={FadeInDown.duration(theme.motion.base).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(theme.motion.fast).reduceMotion(ReduceMotion.System)}
      style={[styles.wrap, { bottom: insets.bottom + bottomOffset + theme.spacing.md }]}
      pointerEvents="box-none">
      <View style={styles.toast} accessibilityLiveRegion="polite" testID="toast">
        <Text variant="label" style={styles.message} numberOfLines={2}>
          {toast.message}
        </Text>
        {toast.onUndo || (toast.onAction && toast.actionLabel) ? (
          <Pressable
            onPress={() => {
              if (toast.onUndo) toast.onUndo();
              else toast.onAction?.();
              onHide();
            }}
            hitSlop={theme.spacing.sm}
            accessibilityRole="button"
            accessibilityLabel={toast.onUndo ? translate('common.undo') : toast.actionLabel}
            testID={toast.onUndo ? 'toast-undo' : 'toast-action'}>
            <Text variant="label" style={styles.undo}>
              {toast.onUndo ? translate('common.undo') : toast.actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', left: t.spacing.md, right: t.spacing.md },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    minHeight: t.touchTarget,
    paddingHorizontal: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderRadius: t.radius.md,
    // Inverted surface: dark toast on cream, cream toast on midnight.
    backgroundColor: t.colors.text,
    ...t.shadow.soft,
  },
  message: { flex: 1, color: t.colors.bg },
  undo: { color: t.colors.bg, textDecorationLine: 'underline' },
}));
