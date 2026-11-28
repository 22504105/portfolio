import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Button, IconButton, Text } from '@/components/ui';
import type { Habit } from '@/db/repositories';
import { quantityStep, stepQuantity } from '@/domain/today';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

function formatQuantity(habit: Habit, quantity: number): string {
  if (habit.trackingType === 'duration') return t('count.minutes', { count: quantity });
  return habit.unit ? `${quantity} ${habit.unit}` : String(quantity);
}

/**
 * Quantity stepper for count / duration habits on Today (SPEC §10, §13.2). The value is written only
 * on Save / Mark complete / Clear, so stepping back and forth does not create sync noise.
 */
export function HabitLogSheet({
  habit,
  initial,
  onSave,
  onClose,
  dayLabel,
}: {
  habit: Habit | null;
  initial: number;
  /** Shown above the stepper; defaults to "Today" (the habit details screen logs past days). */
  dayLabel?: string;
  onSave: (habit: Habit, quantity: number) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      open={habit !== null}
      onClose={onClose}
      title={habit?.name}
      testID="habit-log-sheet">
      {habit ? (
        <SheetBody
          key={habit.id}
          habit={habit}
          initial={initial}
          onSave={onSave}
          onClose={onClose}
          dayLabel={dayLabel}
        />
      ) : null}
    </BottomSheet>
  );
}

function SheetBody({
  habit,
  initial,
  onSave,
  onClose,
  dayLabel,
}: {
  habit: Habit;
  initial: number;
  dayLabel?: string;
  onSave: (habit: Habit, quantity: number) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [quantity, setQuantity] = useState(initial);
  const target = habit.targetQuantity ?? 1;
  const step = quantityStep(habit.trackingType === 'duration' ? 'duration' : 'count');
  const save = (value: number) => {
    onSave(habit, value);
    onClose();
  };

  return (
    <View style={styles.body}>
      <Text variant="eyebrow" color="textSecondary" align="center">
        {dayLabel ?? t('habitLog.today')}
      </Text>
      <View style={styles.stepper}>
        <IconButton
          icon={Minus}
          variant="outline"
          size={48}
          accessibilityLabel={t('habitLog.decrease')}
          disabled={quantity <= 0}
          onPress={() => setQuantity((q) => stepQuantity(q, -step))}
          testID="habit-log-minus"
        />
        <Text
          variant="headline"
          align="center"
          style={styles.value}
          accessibilityLiveRegion="polite"
          testID="habit-log-value">
          {formatQuantity(habit, quantity)}
        </Text>
        <IconButton
          icon={Plus}
          variant="outline"
          size={48}
          accessibilityLabel={t('habitLog.increase')}
          onPress={() => setQuantity((q) => stepQuantity(q, step))}
          testID="habit-log-plus"
        />
      </View>
      <Text variant="label" color="textSecondary" align="center">
        {t('habitLog.target', { value: formatQuantity(habit, target) })}
      </Text>
      <View style={styles.actions}>
        <Button
          label={t('habitLog.save')}
          onPress={() => save(quantity)}
          fullWidth
          testID="habit-log-save"
        />
        <Button
          label={t('habitLog.complete')}
          variant="secondary"
          onPress={() => save(Math.max(quantity, target))}
          fullWidth
          testID="habit-log-complete"
        />
        {initial > 0 ? (
          <Button
            label={t('habitLog.clear')}
            variant="quiet"
            onPress={() => save(0)}
            testID="habit-log-clear"
            style={styles.center}
          />
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.spacing.sm, paddingBottom: t.spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { flex: 1, fontVariant: ['tabular-nums'] },
  actions: { gap: t.spacing.xs, marginTop: t.spacing.sm },
  center: { alignSelf: 'center' },
}));
