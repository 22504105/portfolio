import type { ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { t as translate } from '@/i18n';
import { makeStyles } from '@/theme';

import { Button } from './Button';
import { Text } from './Text';

type DialogAction = { label: string; onPress: () => void };

export type DialogProps = {
  open: boolean;
  title: string;
  message?: string;
  children?: ReactNode;
  onClose: () => void;
  primaryAction?: DialogAction;
  /** Shown as the secondary button; defaults to "Cancel" → onClose. */
  secondaryLabel?: string;
  destructive?: boolean;
  testID?: string;
};

/** Centred modal dialog. Android back and backdrop tap close it. */
export function Dialog({
  open,
  title,
  message,
  children,
  onClose,
  primaryAction,
  secondaryLabel,
  destructive = false,
  testID,
}: DialogProps) {
  const styles = useStyles();
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropPress}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={translate('common.close')}
        />
        <View style={styles.card} accessibilityViewIsModal testID={testID}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {message ? (
            <Text variant="body" color="textSecondary">
              {message}
            </Text>
          ) : null}
          {children}
          <View style={styles.actions}>
            <Button
              label={secondaryLabel ?? translate('common.cancel')}
              variant="ghost"
              onPress={onClose}
              testID={testID ? `${testID}-cancel` : undefined}
            />
            {primaryAction ? (
              <Button
                label={primaryAction.label}
                variant={destructive ? 'destructive' : 'primary'}
                onPress={primaryAction.onPress}
                testID={testID ? `${testID}-confirm` : undefined}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  testID?: string;
};

/** Yes/no confirmation, e.g. before restoring a backup or deleting data. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  destructive = false,
  testID,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      message={message}
      onClose={onCancel}
      destructive={destructive}
      primaryAction={{ label: confirmLabel, onPress: onConfirm }}
      testID={testID}
    />
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: {
    flex: 1,
    backgroundColor: t.colors.scrim,
    justifyContent: 'center',
    padding: t.spacing.xl,
  },
  backdropPress: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  card: {
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.lg,
    padding: t.spacing.xl,
    gap: t.spacing.md,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: t.spacing.xs,
  },
}));
