import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  AppInput,
  ConfirmationModal,
  GradientHeader,
  ListCard,
  PageSurface,
  SegmentedControl,
  SelectDropdown,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import {
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_ICON_OPTIONS,
  categoryFormSchema,
  type CategoryFormValues,
  type CategoryRecord,
  type CategoryTxType,
} from '../domain/CategoryPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditCategory'>;

export function AddEditCategoryScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const categoryId = route.params?.categoryId;
  const presetTxType = route.params?.presetTxType ?? 'EXPENSE';
  const presetParentId = route.params?.presetParentId ?? null;
  const isEditing = Boolean(categoryId);

  const [parentOptions, setParentOptions] = useState<CategoryRecord[]>([]);
  const [typeLocked, setTypeLocked] = useState(Boolean(presetParentId));
  const [parentLocked, setParentLocked] = useState(false);
  const [totalReferences, setTotalReferences] = useState(0);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);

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
  } = useControlledForm<CategoryFormValues>(
    {
      name: '',
      txType: presetTxType,
      parentId: presetParentId,
      iconName: presetTxType === 'INCOME' ? 'briefcase' : 'shoppingBag',
      colorHex: CATEGORY_COLOR_SWATCHES[0],
    },
    categoryFormSchema
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const useCases = getAppContainer().ledger.categoryUseCases;
        let currentType = presetTxType;
        if (categoryId) {
          const details = await useCases.getCategoryDetails(categoryId);
          if (details.category && active) {
            currentType = details.category.txType;
            setTypeLocked(details.hasChildren || details.totalReferences > 0);
            setParentLocked(details.hasChildren);
            setTotalReferences(details.totalReferences);
            resetForm({
              name: details.category.name,
              txType: details.category.txType,
              parentId: details.category.parentId,
              iconName: details.category.iconName,
              colorHex: details.category.colorHex,
            });
          }
        }
        const parents = await useCases.listActiveParents(currentType, categoryId);
        if (active) {
          setParentOptions(parents);
        }
      } catch (err) {
        if (active) {
          setSubmitError(err instanceof Error ? err.message : 'Unable to load category data.');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [categoryId, presetTxType, resetForm, setSubmitError]);

  useEffect(() => {
    let active = true;
    getAppContainer()
      .ledger.categoryUseCases.listActiveParents(values.txType, categoryId)
      .then((parents) => {
        if (active) {
          setParentOptions(parents);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [values.txType, categoryId]);

  const parentDropdownOptions = useMemo(
    () => [
      { value: '__ROOT__', label: 'None (Top-level Category)', description: 'Depth level 1' },
      ...parentOptions.map((parent) => ({
        value: parent.id,
        label: parent.name,
        description: 'Top-level parent',
      })),
    ],
    [parentOptions]
  );

  const handleSave = async () => {
    const valid = validateAll();
    if (!valid) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const useCases = getAppContainer().ledger.categoryUseCases;
      if (categoryId) {
        await useCases.updateCategory(categoryId, valid);
      } else {
        await useCases.createCategory(valid);
      }
      navigation.goBack();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!categoryId) return;
    setConfirmArchiveOpen(false);
    setSubmitting(true);
    try {
      await getAppContainer().ledger.categoryUseCases.archiveCategory(categoryId);
      navigation.goBack();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to archive category.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!categoryId) return;
    setConfirmDeleteOpen(false);
    setSubmitting(true);
    try {
      await getAppContainer().ledger.categoryUseCases.deleteUnusedCategory(categoryId);
      navigation.goBack();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to delete category.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title={isEditing ? 'Edit Category' : 'Add Category'}
        subtitle="Maximum 2 levels with strict type parity"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface keyboardAware>
        {submitError ? (
          <StateBanner kind="error" title="Could not save category" description={submitError} />
        ) : null}

        <ListCard>
          <View style={styles.formGap}>
            <AppInput
              testID="category-name-input"
              label="Category Name *"
              value={values.name}
              onChangeText={(text) => setField('name', text)}
              placeholder="e.g. Dining Out or Freelance"
              error={errors.name}
              maxLength={40}
            />

            <View style={styles.fieldGap}>
              <Text
                style={{
                  color: tokens.colors.textSecondary,
                  fontSize: tokens.typography.labelMd.fontSize,
                  fontWeight: '600',
                }}
              >
                Category Type
              </Text>
              <SegmentedControl
                testID="category-type-control"
                value={values.txType}
                disabled={typeLocked}
                onChange={(next) => {
                  const nextType = next as CategoryTxType;
                  setField('txType', nextType);
                  setField('parentId', null);
                }}
                options={[
                  { value: 'EXPENSE', label: 'Expense' },
                  { value: 'INCOME', label: 'Income' },
                ]}
              />
              {typeLocked ? (
                <Text
                  style={{
                    color: tokens.colors.textMuted,
                    fontSize: tokens.typography.captionSm.fontSize,
                  }}
                >
                  Locked because a parent category, subcategory, or financial record exists.
                </Text>
              ) : null}
            </View>

            <SelectDropdown
              testID="category-parent-dropdown"
              label="Parent Category"
              value={values.parentId ?? '__ROOT__'}
              disabled={parentLocked}
              options={parentDropdownOptions}
              onSelect={(selectedValue) => {
                const nextParent = selectedValue === '__ROOT__' ? null : selectedValue;
                setField('parentId', nextParent);
                if (nextParent) {
                  setTypeLocked(true);
                } else if (!categoryId) {
                  setTypeLocked(false);
                }
              }}
            />
            <Text
              style={{
                color: tokens.colors.textMuted,
                fontSize: tokens.typography.captionSm.fontSize,
              }}
            >
              {parentLocked
                ? 'Top-level category with subcategories cannot move under another parent.'
                : 'Select a top-level parent to make this a level-2 subcategory.'}
            </Text>
          </View>
        </ListCard>

        <ListCard>
          <View style={styles.formGap}>
            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
              }}
            >
              Icon
            </Text>
            <View style={styles.grid}>
              {CATEGORY_ICON_OPTIONS.map((iconName) => {
                const selected = values.iconName === iconName;
                return (
                  <Pressable
                    key={iconName}
                    testID={`category-icon-${iconName}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Icon ${iconName}`}
                    onPress={() => setField('iconName', iconName)}
                    style={[
                      styles.swatchCell,
                      {
                        minWidth: tokens.minTouchTargetDp,
                        minHeight: tokens.minTouchTargetDp,
                        borderRadius: tokens.radius.md,
                        borderColor: selected ? values.colorHex : tokens.colors.border,
                        backgroundColor: selected ? `${values.colorHex}20` : tokens.colors.surfaceAlt,
                      },
                    ]}
                  >
                    <AppIcon
                      name={iconName}
                      size={20}
                      color={selected ? values.colorHex : tokens.colors.textSecondary}
                    />
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
                marginTop: 6,
              }}
            >
              Color Swatch
            </Text>
            <View style={styles.grid}>
              {CATEGORY_COLOR_SWATCHES.map((hex) => {
                const selected = values.colorHex.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    testID={`category-color-${hex}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Color ${hex}`}
                    onPress={() => setField('colorHex', hex)}
                    style={[
                      styles.colorCell,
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
          </View>
        </ListCard>

        <AppButton
          testID="category-save-button"
          title={isEditing ? 'Save Changes' : 'Create Category'}
          loading={submitting}
          onPress={handleSave}
        />

        {isEditing ? (
          <View style={styles.dangerActions}>
            <AppButton
              testID="category-archive-button"
              title="Archive Category"
              variant="secondary"
              disabled={submitting}
              onPress={() => setConfirmArchiveOpen(true)}
            />
            {totalReferences === 0 && !parentLocked ? (
              <AppButton
                testID="category-delete-button"
                title="Delete Unused Category"
                variant="destructive"
                disabled={submitting}
                onPress={() => setConfirmDeleteOpen(true)}
              />
            ) : null}
          </View>
        ) : null}
      </PageSurface>

      <ConfirmationModal
        visible={confirmArchiveOpen}
        tone="warning"
        title="Archive this category?"
        description="It will disappear from new pickers while preserving all historical financial records."
        confirmLabel="Archive"
        onConfirm={handleArchiveConfirm}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <ConfirmationModal
        visible={confirmDeleteOpen}
        tone="danger"
        title="Delete unused category?"
        description="This category has zero linked records and will be permanently removed."
        confirmLabel="Delete"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formGap: { gap: 14 },
  fieldGap: { gap: 8 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatchCell: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  colorCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerActions: { gap: 10, paddingBottom: 24 },
});
