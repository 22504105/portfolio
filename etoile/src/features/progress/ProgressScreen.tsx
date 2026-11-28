import { SectionedScreen, type Section } from '@/features/shell/SectionedScreen';
import { t } from '@/i18n';

type ProgressSection = 'overview' | 'goals' | 'habits' | 'finance' | 'reviews';

/** Progress: goals, habits, finance, reviews (SPEC §13, §14) — Phases 4 and 5. */
export function ProgressScreen() {
  const sections: Section<ProgressSection>[] = [
    {
      value: 'overview',
      label: t('screens.progress.overview'),
      title: t('screens.progress.overviewTitle'),
      body: t('screens.progress.overviewBody'),
      phase: 'Phase 4',
    },
    {
      value: 'goals',
      label: t('screens.progress.goals'),
      title: t('screens.progress.goalsTitle'),
      body: t('screens.progress.goalsBody'),
      phase: 'Phase 4',
    },
    {
      value: 'habits',
      label: t('screens.progress.habits'),
      title: t('screens.progress.habitsTitle'),
      body: t('screens.progress.habitsBody'),
      phase: 'Phase 4',
    },
    {
      value: 'finance',
      label: t('screens.progress.finance'),
      title: t('screens.progress.financeTitle'),
      body: t('screens.progress.financeBody'),
      phase: 'Phase 5',
    },
    {
      value: 'reviews',
      label: t('screens.progress.reviews'),
      title: t('screens.progress.reviewsTitle'),
      body: t('screens.progress.reviewsBody'),
      phase: 'Phase 4',
    },
  ];
  return (
    <SectionedScreen
      testID="screen-progress"
      eyebrow={t('screens.progress.eyebrow')}
      sectionsLabel={t('screens.progress.sections')}
      sections={sections}
    />
  );
}
