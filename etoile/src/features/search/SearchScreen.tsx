import { InDevelopment } from '@/components/layout/InDevelopment';
import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { t } from '@/i18n';

/** Global search (SPEC §15) — Phase 7. No input yet: a search field that finds nothing would be fake. */
export function SearchScreen() {
  return (
    <Screen header={<TopBar />} testID="screen-search">
      <InDevelopment
        eyebrow={t('screens.search.eyebrow')}
        title={t('screens.search.title')}
        body={t('screens.search.body')}
        phase="Phase 7"
        testID="search-in-development"
      />
    </Screen>
  );
}
