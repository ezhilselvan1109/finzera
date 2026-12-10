import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  AppIcon,
  AppInput,
  BottomSheetModal,
  EmptyState,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import { TAG_COLOR_SWATCHES, type TagRecord } from '../domain/TagPolicy';

export interface TagSelectorSheetProps {
  visible: boolean;
  tags: readonly TagRecord[];
  selectedTagIds: readonly string[];
  onChangeSelectedTagIds: (nextTagIds: string[]) => void;
  onCreateTag?: (name: string, colorHex: string) => Promise<TagRecord>;
  onClose: () => void;
  title?: string;
  testID?: string;
}

export function TagSelectorSheet({
  visible,
  tags,
  selectedTagIds,
  onChangeSelectedTagIds,
  onCreateTag,
  onClose,
  title = 'Select Tags',
  testID,
}: TagSelectorSheetProps) {
  const { tokens } = useAppTheme();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedTagIds), [selectedTagIds]);

  const filtered = useMemo(() => {
    const q = query.trim().replace(/^#+/, '').toLowerCase();
    if (!q) return tags;
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [query, tags]);

  const cleanedQuery = query.trim().replace(/^#+/, '').trim();
  const canQuickCreate =
    Boolean(onCreateTag) &&
    cleanedQuery.length >= 1 &&
    !tags.some((t) => t.name.toLowerCase() === cleanedQuery.toLowerCase());

  const toggleTag = (tagId: string) => {
    if (selectedSet.has(tagId)) {
      onChangeSelectedTagIds(selectedTagIds.filter((id) => id !== tagId));
    } else {
      onChangeSelectedTagIds([...selectedTagIds, tagId]);
    }
  };

  const handleQuickCreate = async () => {
    if (!onCreateTag || !cleanedQuery) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await onCreateTag(cleanedQuery, TAG_COLOR_SWATCHES[0]);
      onChangeSelectedTagIds([...selectedTagIds, created.id]);
      setQuery('');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create tag.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={title}
      subtitle={`${selectedTagIds.length} selected`}
      onClose={onClose}
      testID={testID}
    >
      <View style={styles.body}>
        <AppInput
          label="Search or Create Tag"
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setCreateError(null);
          }}
          placeholder="Search or type a new tag name..."
          leftAdornment={<AppIcon name="tag" size={18} color={tokens.colors.textMuted} />}
          testID={testID ? `${testID}-search` : undefined}
        />

        {createError ? <StateBanner kind="error" title="Tag error" description={createError} /> : null}

        {canQuickCreate ? (
          <AppButton
            testID={testID ? `${testID}-quick-create` : undefined}
            title={`Create "#${cleanedQuery}"`}
            variant="secondary"
            loading={creating}
            onPress={handleQuickCreate}
          />
        ) : null}

        {filtered.length === 0 ? (
          <EmptyState
            icon="tag"
            title="No tags match"
            description="Create a new tag above to label across categories and accounts."
          />
        ) : (
          <View style={styles.chipWrap}>
            {filtered.map((tag) => {
              const selected = selectedSet.has(tag.id);
              const accent = tag.colorHex ?? tokens.colors.primary;
              return (
                <Pressable
                  key={tag.id}
                  testID={testID ? `${testID}-chip-${tag.id}` : undefined}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`Tag ${tag.name}`}
                  onPress={() => toggleTag(tag.id)}
                  style={[
                    styles.chip,
                    {
                      minHeight: tokens.minTouchTargetDp,
                      borderRadius: tokens.radius.pill,
                      borderColor: selected ? accent : tokens.colors.border,
                      backgroundColor: selected ? `${accent}20` : tokens.colors.surfaceAlt,
                    },
                  ]}
                >
                  <AppIcon name="tag" size={14} color={accent} />
                  <Text
                    style={{
                      color: tokens.colors.textPrimary,
                      fontSize: tokens.typography.labelMd.fontSize,
                      fontWeight: selected ? '700' : '500',
                    }}
                  >
                    #{tag.name}
                  </Text>
                  {selected ? <AppIcon name="check" size={14} color={accent} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}

        <AppButton
          testID={testID ? `${testID}-done` : undefined}
          title="Done"
          onPress={onClose}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
  },
});
