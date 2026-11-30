import { router } from 'expo-router';
import { View } from 'react-native';

import { useAuth } from '@/account/AuthProvider';
import { Button, SectionHeader, Text, useToast } from '@/components/ui';
import { useDatabase } from '@/db/DatabaseProvider';
import { prepareDemoDatabase } from '@/db/demo';
import { rememberDemoMode } from '@/db/demo/mode';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/**
 * Development builds only (SPEC §19.4): switch to the separate demo database and back. Profile
 * imports this file behind `isDevEnv`, so the preview APK contains neither the section nor the seed.
 */
export function DemoDataSection() {
  const styles = useStyles();
  const toast = useToast();
  const { owner, switchOwner } = useDatabase();
  const { user } = useAuth();
  const inDemo = owner.kind === 'demo';

  return (
    <View style={styles.group} testID="dev-demo-data">
      <SectionHeader title={t('demo.section')} />
      <Text variant="label" color="textSecondary">
        {inDemo ? t('demo.leaveBody') : t('demo.loadBody')}
      </Text>
      <Button
        label={inDemo ? t('demo.leave') : t('demo.load')}
        variant="secondary"
        onPress={() => {
          rememberDemoMode(!inDemo);
          if (inDemo) {
            // Back to the signed-in account's own file, not the guest one.
            switchOwner(user ? { kind: 'user', userId: user.id } : { kind: 'guest' });
            toast({ message: t('demo.left') });
          } else {
            prepareDemoDatabase();
            switchOwner({ kind: 'demo' });
            toast({ message: t('demo.loaded') });
          }
          router.replace('/');
        }}
        style={styles.start}
        testID={inDemo ? 'dev-demo-leave' : 'dev-demo-load'}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.spacing.xs },
  start: { alignSelf: 'flex-start' },
}));
