import { AppHeader } from '@/components/layout/AppHeader';
import { InDevelopment } from '@/components/layout/InDevelopment';
import { Screen } from '@/components/layout/Screen';
import { t } from '@/i18n';

/** Calendar month / week / day (SPEC §11) — Phase 2. */
export function CalendarScreen() {
  return (
    <Screen header={<AppHeader />} testID="screen-calendar">
      <InDevelopment
        eyebrow={t('screens.calendar.eyebrow')}
        title={t('screens.calendar.title')}
        body={t('screens.calendar.body')}
        phase="Phase 2"
        testID="calendar-in-development"
      />
    </Screen>
  );
}
