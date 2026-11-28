import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { Calendar, CalendarDays, Sparkles, TrendingUp, type LucideIcon } from 'lucide-react-native';
import { PixelRatio, Pressable, View, useWindowDimensions } from 'react-native';

import { FAB, Text } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { useUiStore } from '@/stores/ui';
import { makeStyles, useTheme } from '@/theme';

import { TAB_LABEL, tabLabelSize } from './tabLabelSize';

type TabMeta = { icon: LucideIcon; labelKey: TranslationKey };

/** Route name → icon/label (SPEC §8). Route names come from src/app/(tabs). */
export const TAB_META: Record<string, TabMeta> = {
  index: { icon: Calendar, labelKey: 'tabs.today' },
  calendar: { icon: CalendarDays, labelKey: 'tabs.calendar' },
  studio: { icon: Sparkles, labelKey: 'tabs.studio' },
  progress: { icon: TrendingUp, labelKey: 'tabs.progress' },
};

const SLOT_COUNT = 5;

/**
 * Bottom bar: Today · Calendar · [+] · Studio · Progress in five equal slots
 * (reference: design/stitch/04-calendar-month). The "+" opens the quick-create sheet.
 */
export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();
  const styles = useStyles();
  const openQuickCreate = useUiStore((s) => s.openQuickCreate);
  const { width } = useWindowDimensions();

  const tabs = state.routes.filter((route) => TAB_META[route.name]);
  // One size for all labels (shrinks together, never per tab).
  const longest = Math.max(...tabs.map((r) => t(TAB_META[r.name].labelKey).length));
  const labelSize = tabLabelSize(
    width / SLOT_COUNT - theme.spacing.xxs * 2,
    PixelRatio.getFontScale(),
    longest,
  );
  const renderTab = (route: (typeof state.routes)[number]) => {
    const meta = TAB_META[route.name];
    const index = state.routes.indexOf(route);
    const focused = index === state.index;
    const Icon = meta.icon;
    const label = t(meta.labelKey);
    const color = focused ? theme.colors.primary : theme.colors.textSecondary;

    return (
      <Pressable
        key={route.key}
        onPress={() => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        testID={`tab-${route.name}`}
        style={styles.slot}>
        {/* Space for the ✦ is reserved in every tab so nothing shifts. */}
        <Text variant="micro" color="primary" style={!focused && styles.hidden}>
          ✦
        </Text>
        <Icon size={theme.iconSize.md} color={color} strokeWidth={1.75} />
        <Text
          variant="caption"
          color={focused ? 'primary' : 'textSecondary'}
          numberOfLines={1}
          allowFontScaling={false}
          style={[styles.label, { fontSize: labelSize, lineHeight: Math.round(labelSize * 1.3) }]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {tabs.slice(0, 2).map(renderTab)}
      <View style={styles.slot}>
        <FAB
          accessibilityLabel={t('tabs.create')}
          onPress={() => {
            openQuickCreate();
            try {
              Haptics.selectionAsync().catch(() => {});
            } catch {
              // Haptics are a nicety; never block the action on them.
            }
          }}
          testID="tab-create"
        />
      </View>
      {tabs.slice(2).map(renderTab)}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderTopWidth: t.borderWidth.hairline,
    borderTopColor: t.colors.border,
    paddingTop: t.spacing.xxs,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    paddingHorizontal: t.spacing.xxs,
  },
  hidden: { opacity: 0 },
  label: {
    textTransform: 'uppercase',
    letterSpacing: TAB_LABEL.letterSpacing,
    marginTop: t.spacing.xxs,
    fontFamily: t.typography.label.fontFamily,
  },
}));
