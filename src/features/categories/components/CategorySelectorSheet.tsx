import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AppIcon,
  type AppIconName,
  AppInput,
  BottomSheetModal,
  EmptyState,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { CategoryRecord, CategoryTreeNode, CategoryTxType } from '../domain/CategoryPolicy';

export interface CategorySelectionResult {
  readonly categoryId: string;
  readonly subcategoryId: string | null;
  readonly selectedCategory: CategoryRecord;
}

export interface CategorySelectorSheetProps {
  visible: boolean;
  txType: CategoryTxType;
  tree: readonly CategoryTreeNode[];
  selectedCategoryId?: string | null;
  selectedSubcategoryId?: string | null;
  onSelect: (result: CategorySelectionResult) => void;
  onClose: () => void;
  title?: string;
  testID?: string;
}

export function CategorySelectorSheet({
  visible,
  txType,
  tree,
  selectedCategoryId,
  selectedSubcategoryId,
  onSelect,
  onClose,
  title,
  testID,
}: CategorySelectorSheetProps) {
  const { tokens } = useAppTheme();
  const [query, setQuery] = useState('');

  // Enforce BR-FIN-010: archived categories never appear in active creation pickers.
  const activeTree = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tree
      .filter((node) => !node.category.isArchived && node.category.txType === txType)
      .map((node) => {
        const activeChildren = node.children.filter((child) => !child.isArchived);
        if (!q) {
          return { category: node.category, children: activeChildren };
        }
        const parentMatches = node.category.name.toLowerCase().includes(q);
        const matchingChildren = activeChildren.filter((child) =>
          child.name.toLowerCase().includes(q)
        );
        if (parentMatches) {
          return { category: node.category, children: activeChildren };
        }
        if (matchingChildren.length > 0) {
          return { category: node.category, children: matchingChildren };
        }
        return null;
      })
      .filter((item): item is { category: CategoryRecord; children: CategoryRecord[] } => item !== null);
  }, [query, tree, txType]);

  return (
    <BottomSheetModal
      visible={visible}
      title={title ?? (txType === 'INCOME' ? 'Select Income Category' : 'Select Expense Category')}
      subtitle="Active categories and subcategories"
      onClose={onClose}
      testID={testID}
    >
      <View style={styles.body}>
        <AppInput
          label="Search Categories"
          value={query}
          onChangeText={setQuery}
          placeholder="Search category or subcategory..."
          leftAdornment={<AppIcon name="search" size={18} color={tokens.colors.textMuted} />}
          testID={testID ? `${testID}-search` : undefined}
        />

        {activeTree.length === 0 ? (
          <EmptyState
            icon="category"
            title="No matching active categories"
            description="Archived categories are hidden from new pickers while historical entries remain intact."
          />
        ) : (
          <View style={styles.list}>
            {activeTree.map((node) => {
              const parentSelected =
                selectedCategoryId === node.category.id && !selectedSubcategoryId;
              return (
                <View key={node.category.id} style={styles.group}>
                  <Pressable
                    testID={testID ? `${testID}-cat-${node.category.id}` : undefined}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${node.category.name}`}
                    onPress={() => {
                      onSelect({
                        categoryId: node.category.id,
                        subcategoryId: null,
                        selectedCategory: node.category,
                      });
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.parentRow,
                      {
                        minHeight: tokens.minTouchTargetDp,
                        borderRadius: tokens.radius.md,
                        borderColor: parentSelected ? tokens.colors.primary : tokens.colors.border,
                        backgroundColor: parentSelected
                          ? tokens.colors.primarySoft
                          : pressed
                            ? tokens.colors.surfacePressed
                            : tokens.colors.surface,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconBadge,
                        {
                          backgroundColor: `${node.category.colorHex}20`,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <AppIcon
                        name={node.category.iconName as AppIconName}
                        size={18}
                        color={node.category.colorHex}
                      />
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        color: tokens.colors.textPrimary,
                        fontSize: tokens.typography.bodyLg.fontSize,
                        fontWeight: parentSelected ? '700' : '600',
                      }}
                    >
                      {node.category.name}
                    </Text>
                    {parentSelected ? (
                      <AppIcon name="check" size={18} color={tokens.colors.primary} />
                    ) : null}
                  </Pressable>

                  {node.children.length > 0 ? (
                    <View style={styles.subList}>
                      {node.children.map((sub) => {
                        const subSelected = selectedSubcategoryId === sub.id;
                        return (
                          <Pressable
                            key={sub.id}
                            testID={testID ? `${testID}-sub-${sub.id}` : undefined}
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${sub.name} under ${node.category.name}`}
                            onPress={() => {
                              onSelect({
                                categoryId: node.category.id,
                                subcategoryId: sub.id,
                                selectedCategory: sub,
                              });
                              onClose();
                            }}
                            style={({ pressed }) => [
                              styles.subRow,
                              {
                                minHeight: tokens.minTouchTargetDp,
                                borderRadius: tokens.radius.sm,
                                borderColor: subSelected ? tokens.colors.primary : tokens.colors.divider,
                                backgroundColor: subSelected
                                  ? tokens.colors.primarySoft
                                  : pressed
                                    ? tokens.colors.surfacePressed
                                    : tokens.colors.surfaceAlt,
                              },
                            ]}
                          >
                            <AppIcon
                              name={sub.iconName as AppIconName}
                              size={16}
                              color={sub.colorHex}
                            />
                            <Text
                              style={{
                                flex: 1,
                                color: tokens.colors.textPrimary,
                                fontSize: tokens.typography.bodyMd.fontSize,
                                fontWeight: subSelected ? '700' : '500',
                              }}
                            >
                              {sub.name}
                            </Text>
                            {subSelected ? (
                              <AppIcon name="check" size={16} color={tokens.colors.primary} />
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  list: { gap: 10 },
  group: { gap: 6 },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  iconBadge: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subList: {
    paddingLeft: 20,
    gap: 6,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
});
