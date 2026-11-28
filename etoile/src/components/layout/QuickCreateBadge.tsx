import { View } from 'react-native';

import type { QuickCreateItem } from '@/features/quick-create/items';
import { makeStyles, useTheme } from '@/theme';

/** Round badge for a quick-create item (approved design: 08-quick-create). */
export function QuickCreateBadge({ item, size = 40 }: { item: QuickCreateItem; size?: number }) {
  const theme = useTheme();
  const styles = useStyles();
  const Icon = item.icon;
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size },
        item.fill
          ? { backgroundColor: theme.colors[item.fill] }
          : {
              borderWidth: theme.borderWidth.thin,
              borderColor: theme.colors[item.outline ?? 'text'],
            },
      ]}>
      <Icon size={theme.iconSize.md} color={theme.colors[item.iconColor]} strokeWidth={1.75} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  badge: { borderRadius: t.radius.pill, alignItems: 'center', justifyContent: 'center' },
}));
