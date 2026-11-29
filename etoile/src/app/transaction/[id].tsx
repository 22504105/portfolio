import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { TransactionForm } from '@/features/finance/TransactionForm';
import { SectionGate } from '@/features/lock/LockProvider';

export default function TransactionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const transaction = useRepoQuery([], (repos) => repos.transactions.get(id), [id]);
  if (!transaction) return <Redirect href="/progress" />;
  return (
    <SectionGate section="finance">
      <TransactionForm transaction={transaction} />
    </SectionGate>
  );
}
