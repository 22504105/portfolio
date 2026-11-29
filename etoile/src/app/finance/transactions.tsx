import { TransactionsScreen } from '@/features/finance/TransactionsScreen';
import { SectionGate } from '@/features/lock/LockProvider';

export default function TransactionsRoute() {
  return (
    <SectionGate section="finance">
      <TransactionsScreen />
    </SectionGate>
  );
}
