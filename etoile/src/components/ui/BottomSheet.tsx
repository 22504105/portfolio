import { useEffect, useState, type ReactNode } from 'react';
import {
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Serif italic title, centred (approved design: 08-quick-create). */
  title?: string;
  children: ReactNode;
  testID?: string;
};

/** Drag further than this (dp) or flick faster than this (dp/s) to close. */
const CLOSE_DISTANCE = 96;
const CLOSE_VELOCITY = 900;

/**
 * Themed modal bottom sheet (own implementation — see docs/decisions.md D-012: `@gorhom/bottom-sheet`
 * 5.2.14 does not render on RN 0.88 / Reanimated 4.7 / Gesture Handler 3.3).
 * Controlled with `open`; drag down, backdrop tap and the Android back button call `onClose`.
 * Height follows the content.
 */
export function BottomSheet({ open, onClose, title, children, testID }: BottomSheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Keep the Modal mounted while the close animation runs. Opening mounts it during render
  // (adjusting state to a prop change); the close animation unmounts it when it finishes.
  const [visible, setVisible] = useState(open);
  if (open && !visible) setVisible(true);
  const offset = useSharedValue(windowHeight);
  const duration = theme.motion.slow;
  const keyboardHeight = useKeyboardHeight(visible);

  useEffect(() => {
    const timing = { duration, reduceMotion: ReduceMotion.System };
    if (open) {
      offset.set(windowHeight);
      offset.set(withTiming(0, timing));
    } else {
      offset.set(
        withTiming(windowHeight, timing, (finished) => {
          if (finished) runOnJS(setVisible)(false);
        }),
      );
    }
  }, [open, offset, windowHeight, duration]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      offset.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) {
        runOnJS(onClose)();
      } else {
        offset.set(withTiming(0, { duration, reduceMotion: ReduceMotion.System }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, offset.get() / windowHeight),
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={translate('common.close')}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            // Above the keyboard when it is open (a Modal window is not resized on Android
            // edge-to-edge), otherwise above the gesture / navigation bar.
            { paddingBottom: (keyboardHeight || insets.bottom) + theme.spacing.md },
            sheetStyle,
          ]}
          accessibilityViewIsModal
          testID={testID}>
          <GestureDetector gesture={pan}>
            <View style={styles.handleArea}>
              <View style={styles.handle} />
            </View>
          </GestureDetector>
          {title ? (
            <Text variant="title" align="center" style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Height of the on-screen keyboard while `active`, 0 when hidden. */
function useKeyboardHeight(active: boolean): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!active) return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      // Android reports the height without the navigation bar under the keyboard; the distance
      // from the keyboard's top edge to the bottom of the screen is the space it really covers.
      const fromTop = Dimensions.get('screen').height - e.endCoordinates.screenY;
      setHeight(Math.max(e.endCoordinates.height, fromTop));
    });
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
      setHeight(0);
    };
  }, [active]);
  return height;
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: t.colors.scrim },
  sheet: {
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.lg,
    borderTopRightRadius: t.radius.lg,
    paddingHorizontal: t.spacing.xl,
    gap: t.spacing.md,
    ...t.shadow.soft,
  },
  handleArea: { alignItems: 'center', paddingVertical: t.spacing.sm },
  handle: { width: 36, height: 4, borderRadius: t.radius.pill, backgroundColor: t.colors.border },
  title: { fontFamily: t.typography.display.fontFamily },
}));
