import { useEffect } from 'react';
import { type DimensionValue } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { makeStyles } from '@/theme';

export type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  round?: boolean;
  testID?: string;
};

/** Soft pulsing placeholder; static when the system "reduce motion" setting is on. */
export function Skeleton({ width = '100%', height = 14, round = false, testID }: SkeletonProps) {
  const styles = useStyles();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.5, { duration: 900, reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
  }, [opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.base, round && styles.round, { width, height }, animated]}
    />
  );
}

const useStyles = makeStyles((t) => ({
  base: { backgroundColor: t.colors.surfaceAlt, borderRadius: t.radius.sm },
  round: { borderRadius: t.radius.pill },
}));
