import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { currentLocale, t as translate } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { Dialog } from './Dialog';
import { Text } from './Text';

type PickerMode = 'date' | 'time';

type BaseFieldProps = {
  label: string;
  value: Date | null;
  onChange: (value: Date) => void;
  /** Formats the value for display; defaults to the device locale. */
  format?: (value: Date) => string;
  disabled?: boolean;
  testID?: string;
};

function defaultFormat(mode: PickerMode, value: Date): string {
  return mode === 'date'
    ? new Intl.DateTimeFormat(currentLocale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(value)
    : new Intl.DateTimeFormat(currentLocale(), { hour: '2-digit', minute: '2-digit' }).format(
        value,
      );
}

/**
 * Shared row for DateField / TimeField. Android uses the native dialog; iOS shows the native
 * inline picker inside a Dialog (Phase 9 polishes the iOS presentation — docs/ios-notes.md).
 */
function PickerField({
  mode,
  label,
  value,
  onChange,
  format,
  disabled = false,
  testID,
}: BaseFieldProps & { mode: PickerMode }) {
  const theme = useTheme();
  const styles = useStyles();
  const [iosOpen, setIosOpen] = useState(false);
  const [iosDraft, setIosDraft] = useState<Date>(value ?? new Date());
  const display = value
    ? (format ?? ((v: Date) => defaultFormat(mode, v)))(value)
    : translate(mode === 'date' ? 'common.pickDate' : 'common.pickTime');

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: value ?? new Date(),
        mode,
        onChange: (event: DateTimePickerEvent, picked?: Date) => {
          if (event.type === 'set' && picked) onChange(picked);
        },
      });
    } else {
      setIosDraft(value ?? new Date());
      setIosOpen(true);
    }
  };

  return (
    <>
      <Pressable
        onPress={open}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        accessibilityState={{ disabled }}
        testID={testID}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Text variant="body" color={disabled ? 'disabledText' : 'text'}>
          {label}
        </Text>
        <Text variant="body" color={value ? 'primary' : 'textSecondary'} numberOfLines={1}>
          {display}
        </Text>
      </Pressable>
      {Platform.OS !== 'android' ? (
        <Dialog
          open={iosOpen}
          title={label}
          onClose={() => setIosOpen(false)}
          primaryAction={{
            label: translate('common.confirm'),
            onPress: () => {
              onChange(iosDraft);
              setIosOpen(false);
            },
          }}>
          <View style={styles.iosPicker}>
            <DateTimePicker
              value={iosDraft}
              mode={mode}
              display={mode === 'date' ? 'inline' : 'spinner'}
              accentColor={theme.colors.primary}
              onChange={(_, picked) => picked && setIosDraft(picked)}
            />
          </View>
        </Dialog>
      ) : null}
    </>
  );
}

export function DateField(props: BaseFieldProps) {
  return <PickerField mode="date" {...props} />;
}

export function TimeField(props: BaseFieldProps) {
  return <PickerField mode="time" {...props} />;
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.spacing.md,
    minHeight: t.touchTarget,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
  iosPicker: { alignItems: 'center' },
}));
