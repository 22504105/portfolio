import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Text } from './Text';

export type ProgressRingProps = {
  done: number;
  total: number;
  size?: number;
  /** `rosewood` for daily completion, `sage` for habits. */
  tone?: 'rosewood' | 'sage';
  showLabel?: boolean;
  testID?: string;
};

/**
 * Thin progress ring showing "done/total" (SPEC §5.9: never show a fake 0% — callers render an
 * EmptyState when total is 0, so the ring requires total > 0 to draw progress).
 */
export function ProgressRing({
  done,
  total,
  size = 48,
  tone = 'rosewood',
  showLabel = true,
  testID,
}: ProgressRingProps) {
  const theme = useTheme();
  const styles = useStyles();
  const stroke = 3;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  const fill = tone === 'sage' ? theme.colors.sage : theme.colors.rosewood;
  const track = tone === 'sage' ? theme.colors.surfaceAlt : theme.colors.blush;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="progressbar"
      accessibilityLabel={translate('a11y.progress', { done, total })}
      accessibilityValue={{ min: 0, max: total, now: done }}
      testID={testID}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={fill}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - ratio)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {showLabel ? (
        <View style={styles.label} pointerEvents="none">
          <Text variant="caption" style={styles.figure} numberOfLines={1}>
            {`${done}/${total}`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  label: { ...absoluteFill, alignItems: 'center', justifyContent: 'center' },
  figure: { fontFamily: t.typography.numeric.fontFamily, fontVariant: ['tabular-nums'] },
}));

const absoluteFill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
