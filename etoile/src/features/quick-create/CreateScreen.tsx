import { View } from 'react-native';

import { InDevelopment } from '@/components/layout/InDevelopment';
import { QuickCreateBadge } from '@/components/layout/QuickCreateBadge';
import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { t } from '@/i18n';

import { quickCreateItem, type QuickCreateKind } from './items';

/** Form placeholder for a quick-create item until its phase ships (PROMPTS.md, Prompt 1). */
export function CreateScreen({ kind }: { kind: QuickCreateKind }) {
  const item = quickCreateItem(kind);
  const label = t(item.labelKey);
  return (
    <Screen header={<TopBar kind="close" />} testID={`screen-create-${kind}`}>
      <View>
        <QuickCreateBadge item={item} size={56} />
      </View>
      <InDevelopment
        eyebrow={t('screens.create.eyebrow')}
        title={label}
        body={t('screens.create.body')}
        phase={item.phase}
        showStar={false}
        testID="create-in-development"
      />
    </Screen>
  );
}
