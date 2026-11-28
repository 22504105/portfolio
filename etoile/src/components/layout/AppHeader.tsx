import { router } from 'expo-router';
import { Search, User } from 'lucide-react-native';
import { View } from 'react-native';

import { Chip, IconButton, Text } from '@/components/ui';
import { useDatabase } from '@/db/DatabaseProvider';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

/** ÉTOILE ✦ wordmark · search · avatar (profile is not a tab — SPEC §8). */
export function AppHeader() {
  const styles = useStyles();
  const { owner } = useDatabase();
  return (
    <View style={styles.root}>
      <View style={styles.wordmark} accessibilityRole="header" accessibilityLabel={t('brand.name')}>
        <Text variant="title" style={styles.brand}>
          {t('brand.name')}
        </Text>
        <Text variant="label" color="rosewood">
          ✦
        </Text>
        {owner.kind === 'demo' ? (
          <Chip label={t('demo.badge')} tone="blush" testID="header-demo-badge" />
        ) : null}
      </View>
      <View style={styles.actions}>
        <IconButton
          icon={Search}
          accessibilityLabel={t('header.search')}
          onPress={() => router.push('/search')}
          testID="header-search"
        />
        <IconButton
          icon={User}
          variant="primary"
          accessibilityLabel={t('header.profile')}
          onPress={() => router.push('/profile')}
          testID="header-profile"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  brand: { letterSpacing: 3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
}));
