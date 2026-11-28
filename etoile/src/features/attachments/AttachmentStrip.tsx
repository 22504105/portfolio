import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, X } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';

import { Text, useToast } from '@/components/ui';
import { useRepositories } from '@/db/DatabaseProvider';
import type { Attachment } from '@/db/repositories';
import { useRepoQuery } from '@/db/useRepoQuery';
import { t } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import type { AttachmentInput } from '@/validation';

function attachmentsDir(): Directory {
  const dir = new Directory(Paths.document, 'attachments');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/**
 * Picks images with the system photo picker (no storage permission needed on Android 13+) and
 * copies each into the app's documents folder (`attachments/<uuid>.<ext>`), so the attachment
 * survives the picker's cache being cleared. Upload to Supabase Storage comes with Phase 6.
 */
async function pickImages(): Promise<Omit<AttachmentInput, 'entityType' | 'entityId'>[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 0.85,
    selectionLimit: 6,
  });
  if (result.canceled) return [];
  const dir = attachmentsDir();
  return result.assets.map((asset) => {
    const ext = (
      asset.fileName?.split('.').pop() ??
      asset.uri.split('.').pop() ??
      'jpg'
    ).toLowerCase();
    const target = new File(dir, `${randomUUID()}.${ext.length <= 5 ? ext : 'jpg'}`);
    new File(asset.uri).copy(target);
    return {
      localUri: target.uri,
      mimeType: asset.mimeType ?? 'image/jpeg',
      sizeBytes: asset.fileSize ?? null,
      width: asset.width ?? null,
      height: asset.height ?? null,
    };
  });
}

/** Image attachments of a note, journal entry or project: thumbnails, add, remove with Undo. */
export function AttachmentStrip({
  entityType,
  entityId,
  testID,
}: {
  entityType: AttachmentInput['entityType'];
  entityId: string;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const repos = useRepositories();
  const toast = useToast();
  const items = useRepoQuery(['attachments'], (r) => r.attachments.list(entityType, entityId), [
    entityType,
    entityId,
  ]);

  const add = async () => {
    try {
      for (const file of await pickImages())
        repos.attachments.add({ ...file, entityType, entityId });
    } catch (error) {
      console.error('[attachments] add failed', error);
      toast({ message: t('attachments.failed') });
    }
  };

  const remove = (a: Attachment) => {
    repos.attachments.remove(a.id);
    toast({ message: t('attachments.removed'), onUndo: () => repos.attachments.restore(a.id) });
  };

  return (
    <View style={styles.root} testID={testID}>
      <Text variant="eyebrow" color="textSecondary">
        {t('attachments.title')}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {items.map((a) => (
          <View key={a.id} style={styles.thumb}>
            <Image
              source={{ uri: a.localUri ?? undefined }}
              style={styles.image}
              contentFit="cover"
              accessibilityLabel={t('attachments.image')}
            />
            <Pressable
              onPress={() => remove(a)}
              accessibilityRole="button"
              accessibilityLabel={t('attachments.remove')}
              hitSlop={8}
              style={styles.remove}>
              <X size={theme.iconSize.sm} color={theme.colors.bg} />
            </Pressable>
          </View>
        ))}
        <Pressable
          onPress={add}
          accessibilityRole="button"
          accessibilityLabel={t('attachments.add')}
          testID={testID ? `${testID}-add` : undefined}
          style={({ pressed }) => [styles.thumb, styles.add, pressed && styles.pressed]}>
          <ImagePlus size={theme.iconSize.lg} color={theme.colors.textSecondary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const SIZE = 84;

const useStyles = makeStyles((t) => ({
  root: { gap: t.spacing.xs },
  row: { gap: t.spacing.xs },
  thumb: { width: SIZE, height: SIZE, borderRadius: t.radius.md, overflow: 'hidden' },
  image: { width: SIZE, height: SIZE },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    borderWidth: t.borderWidth.thin,
    borderStyle: 'dashed',
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: t.colors.surfaceAlt },
}));
