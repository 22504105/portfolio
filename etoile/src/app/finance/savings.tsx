import { SavingsScreen } from '@/features/finance/SavingsScreens';
import { SectionGate } from '@/features/lock/LockProvider';

export default function SavingsRoute() {
  return (
    <SectionGate section="finance">
      <SavingsScreen />
    </SectionGate>
  );
}
