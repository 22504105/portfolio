import { router } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { EmptyState } from '@/components/ui';
import { t } from '@/i18n';

export default function NotFound() {
  return (
    <Screen scroll={false}>
      <EmptyState
        title={t('screens.notFound.title')}
        action={{ label: t('screens.notFound.action'), onPress: () => router.replace('/') }}
        testID="not-found"
      />
    </Screen>
  );
}
