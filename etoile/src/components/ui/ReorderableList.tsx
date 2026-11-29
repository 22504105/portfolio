import { useCallback, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

/**
 * Drag-to-reorder list (D-004: own Reanimated + Gesture Handler implementation). Long-press a row,
 * drag it, release: the other rows make room while dragging and `onReorder(from, to)` is called on
 * release. Rows may have different heights. Screen readers get "Move up" / "Move down" actions on
 * every row instead of the gesture. Render it inside a ScrollView; it does not scroll itself.
 */
export function ReorderableList<T>({
  items,
  keyOf,
  renderItem,
  onReorder,
  testID,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  onReorder: (from: number, to: number) => void;
  testID?: string;
}) {
  const active = useSharedValue(-1);
  const hover = useSharedValue(-1);
  const dragY = useSharedValue(0);
  const heights = useSharedValue<number[]>([]);

  const setHeight = useCallback(
    (index: number, height: number) => {
      const next = [...heights.get()];
      next[index] = height;
      heights.set(next);
    },
    [heights],
  );

  return (
    <View testID={testID}>
      {items.map((item, index) => (
        <Row
          key={keyOf(item)}
          index={index}
          count={items.length}
          active={active}
          hover={hover}
          dragY={dragY}
          heights={heights}
          onLayoutHeight={setHeight}
          onReorder={onReorder}
          testID={testID ? `${testID}-row-${index}` : undefined}>
          {renderItem(item, index)}
        </Row>
      ))}
    </View>
  );
}

function Row({
  index,
  count,
  active,
  hover,
  dragY,
  heights,
  onLayoutHeight,
  onReorder,
  children,
  testID,
}: {
  testID?: string;
  index: number;
  count: number;
  active: SharedValue<number>;
  hover: SharedValue<number>;
  dragY: SharedValue<number>;
  heights: SharedValue<number[]>;
  onLayoutHeight: (index: number, height: number) => void;
  onReorder: (from: number, to: number) => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const theme = useTheme();

  const pan = Gesture.Pan()
    .activateAfterLongPress(250)
    .onStart(() => {
      active.set(index);
      hover.set(index);
      dragY.set(0);
    })
    .onUpdate((e) => {
      dragY.set(e.translationY);
      const h = heights.get();
      let top = 0;
      for (let i = 0; i < index; i++) top += h[i] ?? 0;
      const center = top + (h[index] ?? 0) / 2 + e.translationY;
      let acc = 0;
      let target = h.length - 1;
      for (let i = 0; i < h.length; i++) {
        acc += h[i] ?? 0;
        if (center < acc) {
          target = i;
          break;
        }
      }
      hover.set(Math.max(0, Math.min(h.length - 1, target)));
    })
    .onFinalize(() => {
      const from = active.get();
      const to = hover.get();
      active.set(-1);
      hover.set(-1);
      dragY.set(0);
      if (from >= 0 && to >= 0 && from !== to) runOnJS(onReorder)(from, to);
    });

  const style = useAnimatedStyle(() => {
    const a = active.get();
    if (a === index) {
      return { transform: [{ translateY: dragY.get() }], zIndex: 10, opacity: 0.95 };
    }
    if (a < 0) return { transform: [{ translateY: 0 }], zIndex: 0, opacity: 1 };
    const shift = heights.get()[a] ?? 0;
    const h = hover.get();
    let y = 0;
    if (a < h && index > a && index <= h) y = -shift;
    if (a > h && index >= h && index < a) y = shift;
    return {
      transform: [
        {
          translateY: withTiming(y, {
            duration: theme.motion.fast,
            reduceMotion: ReduceMotion.System,
          }),
        },
      ],
      zIndex: 0,
      opacity: 1,
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[styles.row, style]}
        testID={testID}
        onLayout={(e: LayoutChangeEvent) => onLayoutHeight(index, e.nativeEvent.layout.height)}
        accessibilityActions={[
          ...(index > 0 ? [{ name: 'moveUp', label: translate('reorder.moveUp') }] : []),
          ...(index < count - 1
            ? [{ name: 'moveDown', label: translate('reorder.moveDown') }]
            : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'moveUp') onReorder(index, index - 1);
          if (e.nativeEvent.actionName === 'moveDown') onReorder(index, index + 1);
        }}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((t) => ({
  row: { backgroundColor: t.colors.bg },
}));
