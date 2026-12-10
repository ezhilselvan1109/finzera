import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AppIcon,
  type AppIconName,
  AppSwitch,
  ConfirmationModal,
  EmptyState,
  FloatingActionButton,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  StatusPill,
  UndoSnackbar,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  buildCategoryTree,
  type CategoryRecord,
  type CategoryTxType,
} from '../domain/CategoryPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'Categories'>;

export function CategoriesScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);

  const [txType, setTxType] = useState<CategoryTxType>('EXPENSE');
  const [showArchived, setShowArchived] = useState(false);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [pendingArchive, setPendingArchive] = useState<{
    category: CategoryRecord;
    activeScheduleCount: number;
  } | null>(null);
  const [undoArchivedIds, setUndoArchivedIds] = useState<string[] | null>(null);
  const [undoCategoryName, setUndoCategoryName] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const container = getAppContainer();
      const [activeNodes, fullNodes] = await Promise.all([
        container.ledger.categoryUseCases.listCategoryTree(txType, false),
        showArchived
          ? container.ledger.categoryUseCases.listCategoryTree(txType, true)
          : Promise.resolve([]),
      ]);
      const source = showArchived ? fullNodes : activeNodes;
      const flat: CategoryRecord[] = [];
      for (const node of source) {
        flat.push(node.category, ...node.children);
      }
      setCategories(flat);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load categories.');
    } finally {
      setHasLoaded(true);
    }
  }, [showArchived, txType]);

  useEffect(() => {
    loadCategories().catch(() => undefined);
  }, [loadCategories, focusTick]);

  const activeTree = useMemo(
    () => buildCategoryTree(categories, { txType, includeArchived: false }),
    [categories, txType]
  );

  const archivedRows = useMemo(
    () => (showArchived ? categories.filter((c) => c.isArchived) : []),
    [categories, showArchived]
  );

  const toggleExpand = (categoryId: string) => {
    setExpandedIds((prev) => ({ ...prev, [categoryId]: !(prev[categoryId] ?? true) }));
  };

  const requestArchive = async (category: CategoryRecord) => {
    try {
      const details = await getAppContainer().ledger.categoryUseCases.getCategoryDetails(category.id);
      setPendingArchive({
        category,
        activeScheduleCount: details.references.activeScheduledTransactions,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to inspect category usage.');
    }
  };

  const confirmArchive = async () => {
    if (!pendingArchive) return;
    const target = pendingArchive.category;
    setPendingArchive(null);
    try {
      const res = await getAppContainer().ledger.categoryUseCases.archiveCategory(target.id);
      setUndoArchivedIds([...res.archivedIds]);
      setUndoCategoryName(target.name);
      setStatusMessage(
        res.activeScheduledCount > 0
          ? `"${target.name}" archived (${res.activeScheduledCount} active scheduled reminder(s) may need reassignment).`
          : `"${target.name}" archived cleanly. Historical records remain intact.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to archive category.');
    }
  };

  const handleUnarchive = async (category: CategoryRecord) => {
    try {
      await getAppContainer().ledger.categoryUseCases.unarchiveCategories([category.id]);
      setStatusMessage(`"${category.name}" restored to active categories.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to restore category.');
    }
  };

  const handleUndoArchive = async () => {
    if (!undoArchivedIds || undoArchivedIds.length === 0) return;
    const ids = undoArchivedIds;
    setUndoArchivedIds(null);
    try {
      await getAppContainer().ledger.categoryUseCases.unarchiveCategories(ids);
      setStatusMessage(`Restored "${undoCategoryName}" to active categories.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to undo archive.');
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Categories"
        subtitle="Two-level expense & income taxonomy"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface>
        <SegmentedControl
          testID="categories-type-segmented"
          value={txType}
          onChange={(v) => setTxType(v as CategoryTxType)}
          options={[
            { value: 'EXPENSE', label: 'Expense' },
            { value: 'INCOME', label: 'Income' },
          ]}
        />

        <ListCard>
          <AppSwitch
            testID="categories-show-archived-switch"
            label="Show Archived Categories"
            description="Archived items stay hidden from new forms while preserving history"
            value={showArchived}
            onValueChange={setShowArchived}
          />
        </ListCard>

        {errorMessage ? (
          <StateBanner kind="error" title="Category error" description={errorMessage} />
        ) : null}

        {statusMessage ? (
          <StateBanner
            kind="info"
            title="Updated"
            description={statusMessage}
            actionLabel="Dismiss"
            onAction={() => setStatusMessage(null)}
          />
        ) : null}

        <SectionHeader
          title={txType === 'EXPENSE' ? 'Active Expense Categories' : 'Active Income Categories'}
          subtitle={`${activeTree.length} parent categories`}
        />

        {hasLoaded && activeTree.length === 0 ? (
          <EmptyState
            icon="category"
            title={`No active ${txType.toLowerCase()} categories`}
            description="Tap + to add a custom category or run starter seed defaults."
            actionLabel="Add Category"
            onAction={() => navigation.navigate('AddEditCategory', { presetTxType: txType })}
          />
        ) : (
          <View style={styles.treeList}>
            {activeTree.map((node) => {
              const isExpanded = expandedIds[node.category.id] ?? true;
              return (
                <ListCard key={node.category.id}>
                  <View style={styles.parentHeader}>
                    <Pressable
                      testID={`category-toggle-${node.category.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${node.category.name} (${node.children.length} subcategories)`}
                      onPress={() => toggleExpand(node.category.id)}
                      style={styles.parentTitleBtn}
                    >
                      <View
                        style={[
                          styles.iconBadge,
                          {
                            backgroundColor: `${node.category.colorHex}20`,
                            borderRadius: tokens.radius.md,
                          },
                        ]}
                      >
                        <AppIcon
                          name={node.category.iconName as AppIconName}
                          size={20}
                          color={node.category.colorHex}
                        />
                      </View>
                      <View style={styles.titleCol}>
                        <Text
                          style={{
                            color: tokens.colors.textPrimary,
                            fontSize: tokens.typography.headingMd.fontSize,
                            fontWeight: '700',
                          }}
                        >
                          {node.category.name}
                        </Text>
                        <Text
                          style={{
                            color: tokens.colors.textMuted,
                            fontSize: tokens.typography.captionSm.fontSize,
                          }}
                        >
                          {node.children.length}{' '}
                          {node.children.length === 1 ? 'subcategory' : 'subcategories'}
                          {node.category.isSystem ? ' · Default' : ''}
                        </Text>
                      </View>
                    </Pressable>

                    <View style={styles.rowActions}>
                      <Pressable
                        testID={`category-add-sub-${node.category.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Add subcategory under ${node.category.name}`}
                        onPress={() =>
                          navigation.navigate('AddEditCategory', {
                            presetTxType: node.category.txType,
                            presetParentId: node.category.id,
                          })
                        }
                        style={styles.actionHit}
                      >
                        <AppIcon name="plus" size={18} color={tokens.colors.primary} />
                      </Pressable>

                      <Pressable
                        testID={`category-edit-${node.category.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${node.category.name}`}
                        onPress={() =>
                          navigation.navigate('AddEditCategory', {
                            categoryId: node.category.id,
                          })
                        }
                        style={styles.actionHit}
                      >
                        <AppIcon name="edit" size={18} color={tokens.colors.textSecondary} />
                      </Pressable>

                      <Pressable
                        testID={`category-archive-${node.category.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Archive ${node.category.name}`}
                        onPress={() => requestArchive(node.category)}
                        style={styles.actionHit}
                      >
                        <AppIcon name="trash" size={18} color={tokens.colors.warning} />
                      </Pressable>
                    </View>
                  </View>

                  {isExpanded && node.children.length > 0 ? (
                    <View
                      style={[
                        styles.childrenContainer,
                        { borderTopColor: tokens.colors.divider },
                      ]}
                    >
                      {node.children.map((child) => (
                        <View
                          key={child.id}
                          style={[
                            styles.childRow,
                            {
                              backgroundColor: tokens.colors.surfaceAlt,
                              borderRadius: tokens.radius.sm,
                            },
                          ]}
                        >
                          <AppIcon
                            name={child.iconName as AppIconName}
                            size={16}
                            color={child.colorHex}
                          />
                          <Text
                            style={{
                              flex: 1,
                              color: tokens.colors.textPrimary,
                              fontSize: tokens.typography.bodyMd.fontSize,
                              fontWeight: '500',
                            }}
                          >
                            {child.name}
                          </Text>
                          <Pressable
                            testID={`category-edit-${child.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${child.name}`}
                            onPress={() =>
                              navigation.navigate('AddEditCategory', { categoryId: child.id })
                            }
                            style={styles.smallActionHit}
                          >
                            <AppIcon name="edit" size={16} color={tokens.colors.textSecondary} />
                          </Pressable>
                          <Pressable
                            testID={`category-archive-${child.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Archive ${child.name}`}
                            onPress={() => requestArchive(child)}
                            style={styles.smallActionHit}
                          >
                            <AppIcon name="trash" size={16} color={tokens.colors.warning} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </ListCard>
              );
            })}
          </View>
        )}

        {showArchived && archivedRows.length > 0 ? (
          <View style={styles.archivedSection}>
            <SectionHeader
              title="Archived Categories"
              subtitle="Historical transactions keep resolving these names and icons"
            />
            {archivedRows.map((cat) => (
              <ListCard key={cat.id}>
                <View style={styles.archivedRow}>
                  <AppIcon name={cat.iconName as AppIconName} size={18} color={cat.colorHex} />
                  <View style={styles.titleCol}>
                    <Text
                      style={{
                        color: tokens.colors.textPrimary,
                        fontSize: tokens.typography.bodyLg.fontSize,
                        fontWeight: '600',
                      }}
                    >
                      {cat.name}
                    </Text>
                    <Text
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.typography.captionSm.fontSize,
                      }}
                    >
                      {cat.parentId ? 'Subcategory (Archived)' : 'Category (Archived)'}
                    </Text>
                  </View>
                  <StatusPill label="(Archived)" tone="neutral" />
                  <Pressable
                    testID={`category-unarchive-${cat.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${cat.name}`}
                    onPress={() => handleUnarchive(cat)}
                    style={[
                      styles.restoreBtn,
                      {
                        borderColor: tokens.colors.primary,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: tokens.colors.primary,
                        fontSize: tokens.typography.labelMd.fontSize,
                        fontWeight: '700',
                      }}
                    >
                      Restore
                    </Text>
                  </Pressable>
                </View>
              </ListCard>
            ))}
          </View>
        ) : null}
      </PageSurface>

      <FloatingActionButton
        testID="categories-add-fab"
        accessibilityLabel="Add Category"
        onPress={() => navigation.navigate('AddEditCategory', { presetTxType: txType })}
      />

      <ConfirmationModal
        visible={pendingArchive !== null}
        tone="warning"
        title={`Archive "${pendingArchive?.category.name ?? ''}"?`}
        description={
          pendingArchive && pendingArchive.activeScheduleCount > 0
            ? `This category is used by ${pendingArchive.activeScheduleCount} active scheduled transaction(s). Archiving hides it from new forms while preserving all historical records intact.`
            : 'Archiving removes this category from new transaction pickers while keeping historical transactions and reports completely intact.'
        }
        confirmLabel="Archive"
        onConfirm={confirmArchive}
        onCancel={() => setPendingArchive(null)}
      />

      <UndoSnackbar
        visible={undoArchivedIds !== null}
        message={`Archived "${undoCategoryName}".`}
        onUndo={handleUndoArchive}
        onDismiss={() => setUndoArchivedIds(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  treeList: { gap: 10, paddingBottom: 76 },
  parentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  parentTitleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  iconBadge: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: { flex: 1, gap: 2 },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionHit: {
    minWidth: 44,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallActionHit: {
    minWidth: 40,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  childrenContainer: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 6,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 8,
    minHeight: 48,
  },
  archivedSection: { gap: 10, paddingBottom: 76 },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  restoreBtn: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
  },
});
