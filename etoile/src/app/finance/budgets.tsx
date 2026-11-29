import { BudgetsScreen } from '@/features/finance/BudgetsScreen';
import { SectionGate } from '@/features/lock/LockProvider';

export default function BudgetsRoute() {
  return (
    <SectionGate section="finance">
      <BudgetsScreen />
    </SectionGate>
  );
}
