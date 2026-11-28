import { ChevronLeft, Minus, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { IconButton, Text } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

/** Progress dots under the onboarding content (approved designs 02-welcome, 03-*). */
export function StepDots({ step, total }: { step: number; total: number }) {
  const styles = useStyles();
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityLabel={t('onboarding.step', { step: step + 1, total })}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
      ))}
    </View>
  );
}

/** Back chevron + ÉTOILE ✦ wordmark (steps 2–5). */
export function OnboardingHeader({ onBack }: { onBack: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.header}>
      <IconButton
        icon={ChevronLeft}
        accessibilityLabel={t('common.back')}
        onPress={onBack}
        testID="onboarding-back"
      />
      <View style={styles.wordmark} accessible accessibilityLabel={t('brand.name')}>
        <Text variant="title" style={styles.brand}>
          {t('brand.name')}
        </Text>
        <Text variant="label" color="rosewood">
          ✦
        </Text>
      </View>
    </View>
  );
}

/** Large four-point star behind the welcome headline — decoration only. */
export function WelcomeStar({ size = 260 }: { size?: number }) {
  const theme = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Path
        d="M50 0 C53 34 66 47 100 50 C66 53 53 66 50 100 C47 66 34 53 0 50 C34 47 47 34 50 0 Z"
        fill={theme.colors.blush}
        opacity={0.6}
      />
    </Svg>
  );
}

/**
 * "‹ 06:00 ›" hour picker. A stepper instead of the mock's slider: exact, works with large fonts,
 * and is an adjustable control for screen readers (docs/design-system.md).
 */
export function HourStepper({
  label,
  value,
  onChange,
  min,
  max,
  testID,
}: {
  label: string;
  value: number;
  onChange: (hour: number) => void;
  min: number;
  max: number;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const text = `${String(value).padStart(2, '0')}:00`;
  const change = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => change(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      testID={testID}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => change(-1)}
          disabled={value <= min}
          hitSlop={8}
          style={styles.stepperButton}
          testID={testID ? `${testID}-minus` : undefined}>
          <Minus
            size={theme.iconSize.md}
            color={value <= min ? theme.colors.disabledText : theme.colors.text}
          />
        </Pressable>
        <Text variant="title" color="primary" style={styles.stepperValue}>
          {text}
        </Text>
        <Pressable
          onPress={() => change(1)}
          disabled={value >= max}
          hitSlop={8}
          style={styles.stepperButton}
          testID={testID ? `${testID}-plus` : undefined}>
          <Plus
            size={theme.iconSize.md}
            color={value >= max ? theme.colors.disabledText : theme.colors.text}
          />
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: t.radius.pill, backgroundColor: t.colors.misty },
  dotActive: { width: 24, backgroundColor: t.colors.primary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.xs,
    minHeight: 56,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  brand: { letterSpacing: 3 },
  stepper: { flex: 1, gap: t.spacing.xxs },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperButton: {
    width: 40,
    height: 40,
    borderRadius: t.radius.pill,
    borderWidth: t.borderWidth.thin,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { fontVariant: ['tabular-nums'] },
}));
