import Constants from 'expo-constants';
import { router } from 'expo-router';
import { View } from 'react-native';

import { InDevelopment } from '@/components/layout/InDevelopment';
import { AccountSection } from '@/features/account/AccountSection';
import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { ListRow, SectionHeader, Select, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useRepositories } from '@/db/DatabaseProvider';
import { usePreferences } from '@/db/hooks';
import type { ThemePreference } from '@/stores/ui';
import { makeStyles } from '@/theme';

type LanguageChoice = 'system' | 'en' | 'ru';

// Development builds only (SPEC 19.4). The condition must stay inline (same as `isDevEnv` in
// src/config/env.ts): both parts are build-time constants, so Metro removes the require — and the
// demo seed behind it — from the preview APK.
const DemoDataSection: (() => React.ReactElement) | null =
  __DEV__ || process.env.EXPO_PUBLIC_APP_ENV === 'development'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/features/dev/DemoDataSection').DemoDataSection
    : null;

/**
 * Profile and settings (SPEC §18). Theme and language are stored in the local database
 * (user_preferences); the rest of the settings arrive with their phases.
 */
export function ProfileScreen() {
  const styles = useStyles();
  const repos = useRepositories();
  const preferences = usePreferences();
  const theme = (preferences?.theme ?? 'system') as ThemePreference;
  const language: LanguageChoice = (preferences?.language as LanguageChoice | null) ?? 'system';
  const version = Constants.expoConfig?.version ?? '';

  return (
    <Screen header={<TopBar />} testID="screen-profile">
      <InDevelopment
        eyebrow={t('screens.profile.eyebrow')}
        title={t('screens.profile.title')}
        body={t('screens.profile.body')}
        phase="7"
        testID="profile-in-development"
      />
      <AccountSection />
      <View style={styles.group}>
        <SectionHeader title={t('screens.profile.appearance')} />
        <Select<ThemePreference>
          label={t('screens.profile.theme')}
          value={theme}
          onChange={(value) => repos.preferences.update({ theme: value })}
          options={[
            { value: 'system', label: t('screens.profile.themeSystem') },
            { value: 'light', label: t('screens.profile.themeLight') },
            { value: 'dark', label: t('screens.profile.themeDark') },
          ]}
          testID="profile-theme"
        />
        <Select<LanguageChoice>
          label={t('screens.profile.language')}
          value={language}
          onChange={(value) =>
            repos.preferences.update({ language: value === 'system' ? null : value })
          }
          options={[
            { value: 'system', label: t('screens.profile.languageSystem') },
            { value: 'en', label: t('screens.profile.languageEn') },
            { value: 'ru', label: t('screens.profile.languageRu') },
          ]}
          testID="profile-language"
        />
        <Text variant="caption" color="textSecondary">
          {t('screens.profile.themeNote')}
        </Text>
      </View>
      <View style={styles.group}>
        <SectionHeader title={t('data.title')} />
        <ListRow
          title={t('data.title')}
          subtitle={t('data.profileHint')}
          showChevron
          onPress={() => router.push('/settings/data')}
          testID="profile-data"
        />
      </View>
      {DemoDataSection ? <DemoDataSection /> : null}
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
