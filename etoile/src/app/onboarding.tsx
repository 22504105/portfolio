import { Redirect } from 'expo-router';

import { usePreferences } from '@/db/hooks';
import { OnboardingScreen } from '@/features/onboarding/OnboardingScreen';

export default function OnboardingRoute() {
  const preferences = usePreferences();
  if (!preferences) return null;
  // Already onboarded (e.g. a deep link back here): go to Today.
  if (preferences.onboardedAt) return <Redirect href="/" />;
  return <OnboardingScreen />;
}
