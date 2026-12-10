import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  AppInput,
  BottomSheetModal,
  ConfirmationModal,
  EmptyState,
  FloatingActionButton,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SelectDropdown,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import {
  TAG_COLOR_SWATCHES,
  tagFormSchema,
  type TagFormValues,
  type TagRecord,
} from '../domain/TagPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'TagsManager'>;

export function TagsScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);

  const [tags, setTags] = useState<TagRecord[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagRecord | null>(null);

  const [mergeSource, setMergeSource] = useState<TagRecord | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [merging, setMerging] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<TagRecord | null>(null);

  const {
    values,
    errors,
    submitError,
    submitting,
    setField,
    setSubmitError,
    setSubmitting,
    resetForm,
    validateAll,
  } = useControlledForm<TagFormValues>(
    {
      name: '',
      colorHex: TAG_COLOR_SWATCHES[0],
    },
    tagFormSchema
  );

  const loadTags = useCallback(async () => {
    try {
      const list = await getAppContainer().ledger.tagUseCases.listTags();
      setTags(list);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load tags.');
    } finally {
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadTags().catch(() => undefined);
  }, [loadTags, focusTick]);

  const filteredTags = useMemo(() => {
    const q = searchQuery.trim().replace(/^#+/, '').toLowerCase();
    if (!q) return tags;
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [searchQuery, tags]);

  const openCreateSheet = () => {
    setEditingTag(null);
    resetForm({ name: '', colorHex: TAG_COLOR_SWATCHES[0] });
    setEditorOpen(true);
  };

  const openEditSheet = (tag: TagRecord) => {
    setEditingTag(tag);
    resetForm({ name: tag.name, colorHex: tag.colorHex ?? TAG_COLOR_SWATCHES[0] });
    setEditorOpen(true);
  };

  const openMergeSheet = (tag: TagRecord) => {
    const candidates = tags.filter((t) => t.id !== tag.id);
    setMergeSource(tag);
    setMergeTargetId(candidates[0]?.id ?? '');
  };

  const handleSaveTag = async () => {
    const valid = validateAll();
    if (!valid) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const useCases = getAppContainer().ledger.tagUseCases;
      if (editingTag) {
        await useCases.updateTag(editingTag.id, {
          name: valid.name,
          colorHex: valid.colorHex || null,
        });
        setInfoMessage(`Tag "#${valid.name}" updated.`);
      } else {
        await useCases.createTag({
          name: valid.name,
          colorHex: valid.colorHex || null,
        });
        setInfoMessage(`Tag "#${valid.name}" created.`);
      }
      setEditorOpen(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save tag.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergeSource || !mergeTargetId) return;
    setMerging(true);
    try {
      const merged = await getAppContainer().ledger.tagUseCases.mergeTags(
        mergeSource.id,
        mergeTargetId
      );
      setInfoMessage(
        `Merged "#${mergeSource.name}" into "#${merged.name}". Transaction records preserved.`
      );
      setMergeSource(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to merge tags.');
    } finally {
      setMerging(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      await getAppContainer().ledger.tagUseCases.deleteTag(target.id);
      setInfoMessage(`Deleted tag "#${target.name}". Existing transactions were preserved.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete tag.');
    }
  };

  const mergeTargetOptions = useMemo(() => {
    if (!mergeSource) return [];
    return tags
      .filter((t) => t.id !== mergeSource.id)
      .map((t) => ({
        value: t.id,
        label: `#${t.name}`,
        description: `${t.usageCount} linked transactions`,
      }));
  }, [mergeSource, tags]);

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Tags"
        subtitle="Cross-cutting multi-tags independent of categories"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface>
        <AppInput
          testID="tags-search-input"
          label="Search Tags"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search #tags..."
          leftAdornment={<AppIcon name="search" size={18} color={tokens.colors.textMuted} />}
        />

        {errorMessage ? (
          <StateBanner kind="error" title="Tag operation failed" description={errorMessage} />
        ) : null}

        {infoMessage ? (
          <StateBanner
            kind="info"
            title="Tags Updated"
            description={infoMessage}
            actionLabel="Dismiss"
            onAction={() => setInfoMessage(null)}
          />
        ) : null}

        <SectionHeader
          title={`All Tags (${filteredTags.length})`}
          subtitle="Deleting a tag never deletes linked transactions"
        />

        {hasLoaded && filteredTags.length === 0 ? (
          <EmptyState
            icon="tag"
            title="No tags yet"
            description="Create tags like #Essential, #Work, or #Trip to cross-filter future transactions."
            actionLabel="Create Tag"
            onAction={openCreateSheet}
          />
        ) : (
          <View style={styles.list}>
            {filteredTags.map((tag) => {
              const color = tag.colorHex ?? tokens.colors.primary;
              return (
                <ListCard key={tag.id}>
                  <View style={styles.row}>
                    <View
                      style={[
                        styles.iconBadge,
                        { backgroundColor: `${color}20`, borderRadius: tokens.radius.md },
                      ]}
                    >
                      <AppIcon name="tag" size={18} color={color} />
                    </View>

                    <View style={styles.textCol}>
                      <Text
                        style={{
                          color: tokens.colors.textPrimary,
                          fontSize: tokens.typography.headingMd.fontSize,
                          fontWeight: '700',
                        }}
                      >
                        #{tag.name}
                      </Text>
                      <Text
                        style={{
                          color: tokens.colors.textMuted,
                          fontSize: tokens.typography.captionSm.fontSize,
                        }}
                      >
                        {tag.usageCount} {tag.usageCount === 1 ? 'transaction' : 'transactions'}
                      </Text>
                    </View>

                    <StatusPill label={`${tag.usageCount}`} tone="neutral" />

                    <Pressable
                      testID={`tag-edit-${tag.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Rename tag ${tag.name}`}
                      onPress={() => openEditSheet(tag)}
                      style={styles.hit}
                    >
                      <AppIcon name="edit" size={18} color={tokens.colors.textSecondary} />
                    </Pressable>

                    {tags.length > 1 ? (
                      <Pressable
                        testID={`tag-merge-${tag.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Merge tag ${tag.name}`}
                        onPress={() => openMergeSheet(tag)}
                        style={styles.hit}
                      >
                        <AppIcon name="layers" size={18} color={tokens.colors.primary} />
                      </Pressable>
                    ) : null}

                    <Pressable
                      testID={`tag-delete-${tag.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete tag ${tag.name}`}
                      onPress={() => setPendingDelete(tag)}
                      style={styles.hit}
                    >
                      <AppIcon name="trash" size={18} color={tokens.colors.error} />
                    </Pressable>
                  </View>
                </ListCard>
              );
            })}
          </View>
        )}
      </PageSurface>

      <FloatingActionButton
        testID="tags-add-fab"
        accessibilityLabel="Create Tag"
        onPress={openCreateSheet}
      />

      <BottomSheetModal
        visible={editorOpen}
        title={editingTag ? 'Edit Tag' : 'Create Tag'}
        subtitle="Unique case-insensitive name (1–32 chars)"
        onClose={() => setEditorOpen(false)}
        testID="tag-editor-sheet"
      >
        <View style={styles.sheetGap}>
          {submitError ? (
            <StateBanner kind="error" title="Validation error" description={submitError} />
          ) : null}

          <AppInput
            testID="tag-name-input"
            label="Tag Name *"
            value={values.name}
            onChangeText={(t) => setField('name', t)}
            placeholder="e.g. Trip2026 or Essential"
            error={errors.name}
            maxLength={32}
          />

          <View style={styles.colorRow}>
            {TAG_COLOR_SWATCHES.map((hex) => {
              const selected = values.colorHex.toUpperCase() === hex.toUpperCase();
              return (
                <Pressable
                  key={hex}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setField('colorHex', hex)}
                  style={[
                    styles.swatch,
                    {
                      minWidth: tokens.minTouchTargetDp,
                      minHeight: tokens.minTouchTargetDp,
                      borderRadius: tokens.radius.pill,
                      backgroundColor: hex,
                      borderWidth: selected ? 3 : 0,
                      borderColor: tokens.colors.textPrimary,
                    },
                  ]}
                >
                  {selected ? <AppIcon name="check" size={18} color="#FFFFFF" /> : null}
                </Pressable>
              );
            })}
          </View>

          <AppButton
            testID="tag-save-btn"
            title={editingTag ? 'Save Tag' : 'Create Tag'}
            loading={submitting}
            onPress={handleSaveTag}
          />
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={mergeSource !== null}
        title={mergeSource ? `Merge "#${mergeSource.name}"` : 'Merge Tag'}
        subtitle="Reassigns all links without modifying transactions"
        onClose={() => setMergeSource(null)}
        testID="tag-merge-sheet"
      >
        <View style={styles.sheetGap}>
          <SelectDropdown
            testID="tag-merge-target-dropdown"
            label="Merge Into Tag"
            value={mergeTargetId}
            options={mergeTargetOptions}
            onSelect={setMergeTargetId}
          />
          <AppButton
            testID="tag-merge-confirm-btn"
            title="Merge Tags"
            loading={merging}
            disabled={!mergeTargetId}
            onPress={handleConfirmMerge}
          />
        </View>
      </BottomSheetModal>

      <ConfirmationModal
        visible={pendingDelete !== null}
        tone="danger"
        title={`Delete tag '#${pendingDelete?.name ?? ''}'?`}
        description="Existing transactions will be kept without this tag."
        confirmLabel="Delete Tag"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 10, paddingBottom: 76 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  iconBadge: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  textCol: { flex: 1, gap: 2 },
  hit: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  sheetGap: { gap: 14 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { alignItems: 'center', justifyContent: 'center' },
});
