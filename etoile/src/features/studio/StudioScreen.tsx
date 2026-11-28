import { SectionedScreen, type Section } from '@/features/shell/SectionedScreen';
import { t } from '@/i18n';

type StudioSection = 'overview' | 'projects' | 'notes' | 'journal' | 'ideas';

/** Studio: projects, notes, journal, ideas (SPEC §12) — Phase 3. */
export function StudioScreen() {
  const sections: Section<StudioSection>[] = [
    {
      value: 'overview',
      label: t('screens.studio.overview'),
      title: t('screens.studio.overviewTitle'),
      body: t('screens.studio.overviewBody'),
      phase: 'Phase 3',
    },
    {
      value: 'projects',
      label: t('screens.studio.projects'),
      title: t('screens.studio.projectsTitle'),
      body: t('screens.studio.projectsBody'),
      phase: 'Phase 3',
    },
    {
      value: 'notes',
      label: t('screens.studio.notes'),
      title: t('screens.studio.notesTitle'),
      body: t('screens.studio.notesBody'),
      phase: 'Phase 3',
    },
    {
      value: 'journal',
      label: t('screens.studio.journal'),
      title: t('screens.studio.journalTitle'),
      body: t('screens.studio.journalBody'),
      phase: 'Phase 3',
    },
    {
      value: 'ideas',
      label: t('screens.studio.ideas'),
      title: t('screens.studio.ideasTitle'),
      body: t('screens.studio.ideasBody'),
      phase: 'Phase 3',
    },
  ];
  return (
    <SectionedScreen
      testID="screen-studio"
      eyebrow={t('screens.studio.eyebrow')}
      sectionsLabel={t('screens.studio.sections')}
      sections={sections}
    />
  );
}
