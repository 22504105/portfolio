import Constants from 'expo-constants';
import { View } from 'react-native';

import { InDevelopment } from '@/components/layout/InDevelopment';
import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { SectionHeader, Select, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useUiStore, type ThemePreference } from '@/stores/ui';
import { makeStyles } from '@/theme';

/**
 * Profile and settings (SPEC §18). Phase 1a: the theme switch works for the session (it is how
 * light/dark are reviewed); everything else arrives with its phase.
 */
export function ProfileScreen() {
  const styles = useStyles();
  const preference = useUiStore((s) => s.themePreference);
  const setPreference = useUiStore((s) => s.setThemePreference);
  const version = Constants.expoConfig?.version ?? '';

  return (
    <Screen header={<TopBar />} testID="screen-profile">
      <InDevelopment
        eyebrow={t('screens.profile.eyebrow')}
        title={t('screens.profile.title')}
        body={t('screens.profile.body')}
        phase="Phase 1b–7"
        testID="profile-in-development"
      />
      <View style={styles.group}>
        <SectionHeader title={t('screens.profile.appearance')} />
        <Select<ThemePreference>
          label={t('screens.profile.theme')}
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'system', label: t('screens.profile.themeSystem') },
            { value: 'light', label: t('screens.profile.themeLight') },
            { value: 'dark', label: t('screens.profile.themeDark') },
          ]}
          testID="profile-theme"
        />
        <Text variant="caption" color="textSecondary">
          {t('screens.profile.themeNote')}
        </Text>
      </View>
      <View style={styles.group}>
        <SectionHeader title={t('screens.profile.about')} />
        <Text variant="label" color="textSecondary" testID="profile-version">
          {t('screens.profile.version', { version })}
        </Text>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.spacing.xs },
}));
