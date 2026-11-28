import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { TransactionForm } from '@/features/finance/TransactionForm';

export default function TransactionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const transaction = useRepoQuery([], (repos) => repos.transactions.get(id), [id]);
  if (!transaction) return <Redirect href="/progress" />;
  return <TransactionForm transaction={transaction} />;
}
