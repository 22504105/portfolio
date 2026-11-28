import { useState } from 'react';

import { AppHeader } from '@/components/layout/AppHeader';
import { InDevelopment } from '@/components/layout/InDevelopment';
import { Screen } from '@/components/layout/Screen';
import { SegmentedControl } from '@/components/ui';

export type Section<V extends string> = {
  value: V;
  label: string;
  title: string;
  body: string;
  phase: string;
};

/**
 * Tab screen with a segmented control at the top (Studio, Progress — SPEC §8). Each section is
 * an honest "In development" page until its phase ships.
 */
export function SectionedScreen<V extends string>({
  testID,
  eyebrow,
  sectionsLabel,
  sections,
}: {
  testID: string;
  eyebrow: string;
  sectionsLabel: string;
  sections: readonly Section<V>[];
}) {
  const [active, setActive] = useState<V>(sections[0].value);
  const section = sections.find((s) => s.value === active) ?? sections[0];
  return (
    <Screen header={<AppHeader />} testID={testID}>
      <SegmentedControl
        segments={sections}
        value={active}
        onChange={setActive}
        accessibilityLabel={sectionsLabel}
        testID={`${testID}-sections`}
      />
      <InDevelopment
        key={section.value}
        eyebrow={`${eyebrow} · ${section.label}`}
        title={section.title}
        body={section.body}
        phase={section.phase}
        testID={`${testID}-${section.value}`}
      />
    </Screen>
  );
}
