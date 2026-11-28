import { useLocalSearchParams } from 'expo-router';

import { SavingsGoalScreen } from '@/features/finance/SavingsScreens';

export default function SavingsGoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SavingsGoalScreen id={id} />;
}
