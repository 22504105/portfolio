import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/layout/TabBar';
import { usePreferences } from '@/db/hooks';
import { t } from '@/i18n';

export default function TabsLayout() {
  const preferences = usePreferences();
  // First launch → onboarding (SPEC §9.1); later launches → Today. While preferences load the tabs
  // render under the native splash (PreferencesBridge hides it once they are read): returning null
  // here would unmount the tab navigator and make React Navigation warn about changed routes.
  if (preferences && !preferences.onboardedAt) return <Redirect href="/onboarding" />;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="calendar" options={{ title: t('tabs.calendar') }} />
      <Tabs.Screen name="studio" options={{ title: t('tabs.studio') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
    </Tabs>
  );
}
