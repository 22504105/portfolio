import { useEffect, useState } from 'react';

import { AppHeader } from '@/components/layout/AppHeader';
import { InDevelopment } from '@/components/layout/InDevelopment';
import { Screen } from '@/components/layout/Screen';
import { EditorialHeader } from '@/components/ui';
import { dayPart, frenchEyebrow } from '@/domain/greeting';
import { currentLocale, t } from '@/i18n';

/** Re-render once a minute so the greeting follows the clock. */
function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/**
 * Today (SPEC §10). Phase 1a shows the real greeting and date; sections arrive with the data
 * layer (Phase 1b) and the dashboard (Phase 1c).
 */
export function TodayScreen() {
  const now = useNow();
  const part = dayPart(now.getHours());
  const date = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);

  return (
    <Screen header={<AppHeader />} testID="screen-today">
      <EditorialHeader
        eyebrow={t(`greeting.${frenchEyebrow(part)}`)}
        headline={t(`greeting.${part}`)}
        subtitle={date}
        testID="today-greeting"
      />
      <InDevelopment
        eyebrow={t('screens.today.eyebrow')}
        title={t('screens.today.title')}
        body={t('screens.today.body')}
        phase="1c"
        titleVariant="headline"
        showStar={false}
        testID="today-in-development"
      />
    </Screen>
  );
}
