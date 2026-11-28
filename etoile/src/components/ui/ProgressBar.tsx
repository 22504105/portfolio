import { View } from 'react-native';

import { makeStyles } from '@/theme';

export type ProgressBarProps = {
  /** 0..1 */
  value: number;
  tone?: 'rosewood' | 'sage';
  accessibilityLabel: string;
  testID?: string;
};

/** Thin bar: Rosewood on Blush, or Sage on soft cream (approved design: 29-components). */
export function ProgressBar({
  value,
  tone = 'rosewood',
  accessibilityLabel,
  testID,
}: ProgressBarProps) {
  const styles = useStyles();
  const ratio = Math.min(1, Math.max(0, value));
  return (
    <View
      style={[styles.track, tone === 'sage' && styles.trackSage]}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      testID={testID}>
      <View
        style={[styles.fill, tone === 'sage' && styles.fillSage, { width: `${ratio * 100}%` }]}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    height: 4,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.blush,
    overflow: 'hidden',
  },
  trackSage: { backgroundColor: t.colors.surfaceAlt },
  fill: { height: '100%', borderRadius: t.radius.pill, backgroundColor: t.colors.rosewood },
  fillSage: { backgroundColor: t.colors.sage },
}));
