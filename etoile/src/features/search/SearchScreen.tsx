import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { BookOpen, Lightbulb, Lock, Quote, Wallet } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, EntityMarker, SearchField, Text, type EntityKind } from '@/components/ui';
import { deviceTimeZone } from '@/config/timezone';
import { usePreferences } from '@/db/hooks';
import type { SearchResult } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { localDay } from '@/domain/dates';
import { highlight, queryTerms, SEARCH_TYPES, type SearchType } from '@/domain/search';
import { formatClock, isoToHhmm } from '@/domain/time';
import { formatDay } from '@/features/calendar/dateFormat';
import { useMoney } from '@/features/finance/shared';
import { useLock } from '@/features/lock/LockProvider';
import { currentLocale, t } from '@/i18n';
import { useStudioStore } from '@/stores/studio';
import { makeStyles, useTheme } from '@/theme';

/**
 * Global search (SPEC §15, approved designs 28-search and 28-search-no-results): one field,
 * a type filter, results grouped by type with the matched words highlighted. Debounced 250 ms.
 * Journal and transactions stay out of the query while their lock is on; the group shows an
 * Unlock row instead.
 */

const DEBOUNCE_MS = 250;
const WATCHED = [
  'tasks',
  'events',
  'notes',
  'journal_entries',
  'ideas',
  'projects',
  'goals',
  'habits',
  'transactions',
  'categories',
] as const;

type Filter = 'all' | SearchType;
type Item =
  | { kind: 'header'; key: string; type: SearchType; count: number | null }
  | { kind: 'row'; key: string; result: SearchResult }
  | { kind: 'locked'; key: string; section: 'journal' | 'finance' };

const MARKERS: Partial<Record<SearchType, EntityKind>> = {
  tasks: 'task',
  events: 'event',
  projects: 'projectDeadline',
  goals: 'goalDeadline',
  habits: 'habit',
};
const ICONS = { notes: Quote, journal: BookOpen, ideas: Lightbulb, transactions: Wallet } as const;

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function open(result: SearchResult, openIdeas: () => void) {
  const id = result.id;
  switch (result.type) {
    case 'tasks':
      return router.push({ pathname: '/task/[id]', params: { id } });
    case 'events':
      return router.push({ pathname: '/event/[id]', params: { id } });
    case 'notes':
      return router.push({ pathname: '/note/[id]', params: { id } });
    case 'journal':
      return router.push({ pathname: '/journal/[id]', params: { id } });
    case 'projects':
      return router.push({ pathname: '/project/[id]', params: { id } });
    case 'goals':
      return router.push({ pathname: '/goal/[id]', params: { id } });
    case 'habits':
      return router.push({ pathname: '/habit/[id]', params: { id } });
    case 'transactions':
      return router.push({ pathname: '/transaction/[id]', params: { id } });
    case 'ideas':
      // Ideas have no screen of their own: they live in Studio → Ideas.
      openIdeas();
      return router.navigate('/(tabs)/studio');
  }
}

export function SearchScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const lock = useLock();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const debounced = useDebounced(query.trim(), DEBOUNCE_MS);
  const terms = useMemo(() => queryTerms(debounced), [debounced]);

  const journalLocked = lock.isLocked('journal');
  const financeLocked = lock.isLocked('finance');
  const scope: readonly SearchType[] = filter === 'all' ? SEARCH_TYPES : [filter];
  const allowed = scope.filter(
    (x) => !(x === 'journal' && journalLocked) && !(x === 'transactions' && financeLocked),
  );
  const allowedKey = allowed.join(',');

  const results = useRepoQuery(
    WATCHED,
    (r) => (terms.length ? r.search.search(debounced, allowedKey.split(',') as SearchType[]) : []),
    [debounced, allowedKey],
  );

  const items = useMemo<Item[]>(() => {
    if (!terms.length) return [];
    const out: Item[] = [];
    for (const type of SEARCH_TYPES) {
      const rows = results.filter((r) => r.type === type);
      if (rows.length) {
        out.push({ kind: 'header', key: `h-${type}`, type, count: rows.length });
        for (const r of rows) out.push({ kind: 'row', key: `${type}-${r.id}`, result: r });
      }
    }
    // Locked groups go last, as in the design, with no count (counting would leak).
    const lockedGroups: ['journal' | 'transactions', 'journal' | 'finance'][] = [
      ['journal', 'journal'],
      ['transactions', 'finance'],
    ];
    for (const [type, section] of lockedGroups) {
      if (scope.includes(type) && !allowedKey.split(',').includes(type)) {
        out.push({ kind: 'header', key: `h-${type}`, type, count: null });
        out.push({ kind: 'locked', key: `l-${type}`, section });
      }
    }
    return out;
    // `scope` follows `filter`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, terms.length, allowedKey, filter]);

  const openIdeas = useStudioStore((s) => s.setSection);
  const onOpen = useCallback((r: SearchResult) => open(r, () => openIdeas('ideas')), [openIdeas]);
  const onUnlock = useCallback(
    (section: 'journal' | 'finance') => void lock.unlock(section),
    [lock],
  );

  const found = results.length;
  const searching = query.trim() !== debounced;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="screen-search">
      <View style={styles.header}>
        <View style={styles.fieldRow}>
          <View style={styles.field}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              placeholder={t('search.placeholder')}
              autoFocus
              testID="search"
            />
          </View>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.cancel}
            testID="search-cancel">
            <Text variant="body">{t('search.cancel')}</Text>
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityLabel={t('search.filters')}
          keyboardShouldPersistTaps="handled">
          {(['all', ...SEARCH_TYPES] as const).map((f) => (
            <Chip
              key={f}
              label={f === 'all' ? t('search.all') : t(`search.types.${f}`)}
              selected={filter === f}
              onPress={() => setFilter(f)}
              testID={`search-filter-${f}`}
            />
          ))}
        </ScrollView>
      </View>
      <View style={styles.rule} />

      {/* Announced to screen readers when the number of results changes. */}
      {terms.length && !searching ? (
        <Text
          variant="caption"
          color="textSecondary"
          accessibilityLiveRegion="polite"
          style={styles.srOnly}>
          {t('search.resultsCount', { count: found })}
        </Text>
      ) : null}

      {!terms.length ? (
        <View style={styles.empty}>
          <Text variant="body" color="textSecondary" align="center" testID="search-hint">
            {t('search.hint')}
          </Text>
        </View>
      ) : items.length === 0 && !searching ? (
        <View style={styles.empty} testID="search-no-results">
          <Text variant="title" align="center" style={styles.emptyTitle}>
            {t('search.nothingFound', { query: debounced })}
          </Text>
          <Text variant="body" color="textSecondary" align="center">
            {t('search.tryAnother')}
          </Text>
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(i) => i.key}
          getItemType={(i) => i.kind}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.list}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <GroupHeader type={item.type} count={item.count} />
            ) : item.kind === 'locked' ? (
              <LockedRow section={item.section} onUnlock={onUnlock} />
            ) : (
              <ResultRow result={item.result} terms={terms} onOpen={onOpen} />
            )
          }
          testID="search-results"
        />
      )}
    </View>
  );
}

const GroupHeader = memo(function GroupHeader({
  type,
  count,
}: {
  type: SearchType;
  count: number | null;
}) {
  const styles = useStyles();
  const label = t(`search.types.${type}`);
  return (
    <View style={styles.groupHeader}>
      <Text variant="eyebrow" color="textSecondary" accessibilityRole="header">
        {count === null ? label : t('search.section', { type: label, count })}
      </Text>
    </View>
  );
});

const LockedRow = memo(function LockedRow({
  section,
  onUnlock,
}: {
  section: 'journal' | 'finance';
  onUnlock: (section: 'journal' | 'finance') => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => onUnlock(section)}
      accessibilityRole="button"
      style={styles.row}
      testID={`search-unlock-${section}`}>
      <Lock size={theme.iconSize.sm} color={theme.colors.primary} strokeWidth={1.75} />
      <Text variant="body" color="primary" style={styles.rowText}>
        {t(section === 'journal' ? 'search.unlockJournal' : 'search.unlockFinance')}
      </Text>
    </Pressable>
  );
});

function Highlighted({
  text,
  terms,
  variant,
  color,
  numberOfLines,
}: {
  text: string;
  terms: readonly string[];
  variant: 'body' | 'label';
  color: 'text' | 'textSecondary';
  numberOfLines: number;
}) {
  const styles = useStyles();
  const parts = highlight(text, terms);
  return (
    <Text variant={variant} color={color} numberOfLines={numberOfLines}>
      {parts.map((p, i) =>
        p.match ? (
          <Text key={i} variant={variant} style={styles.mark}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

const ResultRow = memo(function ResultRow({
  result,
  terms,
  onOpen,
}: {
  result: SearchResult;
  terms: readonly string[];
  onOpen: (r: SearchResult) => void;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const prefs = usePreferences();
  const { format } = useMoney();
  const timeFormat = prefs?.timeFormat === '12h' ? '12h' : '24h';
  const day = (d: string) => formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' });

  let detail: string | null = result.detail;
  if (result.type === 'events' && result.date) {
    const when = `${day(localDay(new Date(result.date), deviceTimeZone()))} · ${
      result.allDay
        ? t('search.allDay')
        : formatClock(isoToHhmm(result.date), timeFormat, currentLocale())
    }`;
    detail = result.detail ? `${when} · ${result.detail}` : when;
  } else if (
    (result.type === 'tasks' || result.type === 'projects' || result.type === 'goals') &&
    result.detail
  ) {
    detail = day(result.detail);
  } else if (result.type === 'journal') {
    const date = result.date ? day(result.date) : null;
    // "Hide journal previews" (SPEC §18) applies here too: only the date is shown.
    detail = prefs?.hideJournalPreviews ? date : [date, result.detail].filter(Boolean).join(' · ');
  } else if (result.type === 'transactions' && result.money) {
    const amount = format(
      result.money.kind === 'expense' ? -result.money.amountMinor : result.money.amountMinor,
      result.money.currency,
      { sign: 'always' },
    );
    detail = `${result.detail ? day(result.detail) : ''} · ${amount}`;
  }

  const marker = MARKERS[result.type];
  const Icon = result.type in ICONS ? ICONS[result.type as keyof typeof ICONS] : null;
  const title = result.title || t('studio.untitledEntry');
  return (
    <Pressable
      onPress={() => onOpen(result)}
      accessibilityRole="button"
      accessibilityLabel={[t(`search.types.${result.type}`), title, detail]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`search-result-${result.type}-${result.id}`}>
      <View style={styles.markerBox}>
        {marker ? (
          <EntityMarker kind={marker} size={12} />
        ) : Icon ? (
          <Icon size={theme.iconSize.sm} color={theme.colors.textSecondary} strokeWidth={1.5} />
        ) : null}
      </View>
      <View style={styles.rowText}>
        <Highlighted text={title} terms={terms} variant="body" color="text" numberOfLines={2} />
        {detail ? (
          <Highlighted
            text={detail}
            terms={terms}
            variant="label"
            color="textSecondary"
            numberOfLines={2}
          />
        ) : null}
      </View>
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  header: { paddingHorizontal: t.spacing.lg, paddingTop: t.spacing.md, gap: t.spacing.md },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  field: { flex: 1 },
  cancel: { minHeight: t.touchTarget, justifyContent: 'center' },
  chips: { gap: t.spacing.sm, paddingBottom: t.spacing.md },
  rule: { height: t.borderWidth.hairline, backgroundColor: t.colors.border },
  list: { paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.xxxl },
  groupHeader: {
    paddingTop: t.spacing.xl,
    paddingBottom: t.spacing.sm,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.spacing.md,
    minHeight: t.touchTarget,
    paddingVertical: t.spacing.md,
    borderBottomWidth: t.borderWidth.hairline,
    borderBottomColor: t.colors.border,
  },
  pressed: { opacity: 0.6 },
  markerBox: { width: t.iconSize.sm, alignItems: 'center', paddingTop: t.spacing.xs },
  rowText: { flex: 1, gap: t.spacing.xxs },
  mark: { backgroundColor: t.colors.blush, color: t.colors.text },
  // Upper part of the screen, not centred: the keyboard is usually open and would cover it.
  empty: { paddingTop: t.spacing.xxxl, paddingHorizontal: t.spacing.xl, gap: t.spacing.sm },
  emptyTitle: { fontStyle: 'italic' },
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
}));
