import { router } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { EmptyState, ListRow, Text } from '@/components/ui';
import { useRepoQuery } from '@/db/useRepoQuery';
import { longDate } from '@/features/calendar/format';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

const MOODS = ['heavy', 'low', 'steady', 'bright', 'radiant'] as const;

/** Previous reflections by date, newest first (SPEC §11.4). */
export function ReflectionsListScreen() {
  const styles = useStyles();
  const rows = useRepoQuery(['daily_reflections'], (r) => r.reflections.listRecent(365), []);
  return (
    <Screen header={<TopBar title={t('reflection.eyebrow')} />} testID="screen-reflections">
      <Text variant="display" accessibilityRole="header">
        {t('reflection.previousTitle')}
      </Text>
      {rows.length === 0 ? (
        <EmptyState title={t('reflection.noneTitle')} body={t('reflection.noneBody')} />
      ) : (
        <View style={styles.list}>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              title={longDate(r.date)}
              subtitle={[
                r.mood ? t(`reflection.moods.${MOODS[r.mood - 1]}`) : null,
                r.energy ? t('reflection.energyOf', { value: r.energy }) : null,
                r.gratitude ?? r.achievements ?? null,
              ]
                .filter(Boolean)
                .join(' · ')}
              showChevron
              onPress={() =>
                router.push({ pathname: '/reflection/[date]', params: { date: r.date } })
              }
              testID={`reflection-row-${r.date}`}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({ list: {} }));
