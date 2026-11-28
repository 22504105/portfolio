import { View } from 'react-native';

import { BottomSheet, Button, Text } from '@/components/ui';
import type { EditScope } from '@/db/repositories';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/** "This event / This and following / All events" (SPEC §5.5) for a recurring event. */
export function ScopeSheet({
  open,
  mode,
  scopes = ['this', 'following', 'all'],
  onChoose,
  onClose,
}: {
  open: boolean;
  mode: 'edit' | 'delete';
  scopes?: EditScope[];
  onChoose: (scope: EditScope) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t(mode === 'edit' ? 'events.scopeEditTitle' : 'events.scopeDeleteTitle')}
      testID="scope-sheet">
      <View style={styles.body}>
        <Text variant="label" color="textSecondary">
          {t(mode === 'edit' ? 'events.scopeBody' : 'events.scopeDeleteBody')}
        </Text>
        {scopes.map((scope) => (
          <Button
            key={scope}
            label={t(`events.scope.${scope}`)}
            variant={mode === 'delete' ? 'destructive' : scope === 'this' ? 'primary' : 'secondary'}
            onPress={() => onChoose(scope)}
            fullWidth
            testID={`scope-${scope}`}
          />
        ))}
        <Button
          label={t('common.cancel')}
          variant="quiet"
          onPress={onClose}
          style={styles.center}
        />
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.spacing.xs, paddingBottom: t.spacing.sm },
  center: { alignSelf: 'center' },
}));
