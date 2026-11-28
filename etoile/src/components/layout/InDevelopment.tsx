import { View } from 'react-native';

import { Chip, Text } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

export type InDevelopmentProps = {
  eyebrow: string;
  title: string;
  body: string;
  /** Roadmap phase number, e.g. "2" or "1c". */
  phase: string;
  /** Smaller title when the screen already has its own large headline. */
  titleVariant?: 'display' | 'headline';
  /** Hide the decorative star when the screen shows another mark (e.g. an item badge). */
  showStar?: boolean;
  testID?: string;
};

/**
 * Honest placeholder for destinations that are not built yet (SPEC §3.1): clearly labelled
 * "In development", styled as an editorial page rather than a grey stub. No fake data.
 */
export function InDevelopment({
  eyebrow,
  title,
  body,
  phase,
  titleVariant = 'display',
  showStar = true,
  testID,
}: InDevelopmentProps) {
  const styles = useStyles();
  return (
    <View style={styles.root} testID={testID}>
      {showStar ? (
        <Text variant="headline" color="rosewood" style={styles.star} accessibilityElementsHidden>
          ✦
        </Text>
      ) : null}
      <Text variant="eyebrow" color="textSecondary">
        {eyebrow}
      </Text>
      <Text variant={titleVariant} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.rule} />
      <Text variant="body" color="textSecondary">
        {body}
      </Text>
      <View style={styles.meta}>
        <Chip
          label={t('inDevelopment.badge')}
          tone="blush"
          testID={testID ? `${testID}-badge` : undefined}
        />
        <Text variant="caption" color="textSecondary">
          {t('inDevelopment.phase', { phase })}
        </Text>
      </View>
      <Text variant="diary" color="textSecondary">
        {t('inDevelopment.note')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.sm, paddingTop: t.spacing.xl },
  star: { marginBottom: t.spacing.xs },
  rule: {
    width: 48,
    height: t.borderWidth.thin,
    backgroundColor: t.colors.border,
    marginVertical: t.spacing.xs,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, marginTop: t.spacing.xs },
}));
