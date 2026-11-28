import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import { View } from 'react-native';

import { IconButton, Text } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

export type TopBarProps = {
  title?: string;
  /** `close` for modal-like screens (forms), `back` for pushed screens. */
  kind?: 'back' | 'close';
};

/** Simple top bar with a back/close button and a centred serif title (SPEC §2.1). */
export function TopBar({ title, kind = 'back' }: TopBarProps) {
  const styles = useStyles();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={styles.root}>
      <IconButton
        icon={kind === 'close' ? X : ChevronLeft}
        accessibilityLabel={t(kind === 'close' ? 'common.close' : 'common.back')}
        onPress={goBack}
        testID="top-bar-back"
      />
      {title ? (
        <Text variant="title" numberOfLines={1} style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={styles.spacer} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: t.spacing.xs },
  title: { flex: 1, textAlign: 'center', fontFamily: t.typography.display.fontFamily },
  spacer: { width: 40 },
}));
