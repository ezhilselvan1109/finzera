import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { CategorySelectorSheet } from '@features/categories/components/CategorySelectorSheet';
import type { CategoryRecord, CategoryTreeNode } from '@features/categories/domain/CategoryPolicy';
import {
  AmountInput,
  AppButton,
  AppIcon,
  type AppIconName,
  AppInput,
  IconButton,
  StatusPill,
} from '@shared/components';
import {
  type CurrencySymbolPlacement,
  type DecimalSeparatorOption,
  MoneyFormatter,
  type NumberGroupingOption,
} from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  createEmptySplitDraftRow,
  evaluateSplitDraftRows,
  type EvaluatedSplitDraftResult,
  type SplitDraftRow,
} from '../domain/TransactionPolicy';

export { createEmptySplitDraftRow, evaluateSplitDraftRows };
export type { EvaluatedSplitDraftResult, SplitDraftRow };

export interface SplitExpenseEditorProps {
  readonly rows: readonly SplitDraftRow[];
  readonly onChangeRows: (next: SplitDraftRow[]) => void;
  readonly parentAmountMinor: MoneyMinorUnits | null;
  readonly currencyCode: string;
  readonly categories: readonly CategoryRecord[];
  readonly categoryTree: readonly CategoryTreeNode[];
  readonly numberGrouping: NumberGroupingOption;
  readonly decimalSeparator: DecimalSeparatorOption;
  readonly currencySymbolPlacement: CurrencySymbolPlacement;
  readonly submitAttempted?: boolean;
  readonly testID?: string;
}

export function SplitExpenseEditor({
  rows,
  onChangeRows,
  parentAmountMinor,
  currencyCode,
  categories,
  categoryTree,
  numberGrouping,
  decimalSeparator,
  currencySymbolPlacement,
  submitAttempted = false,
  testID = 'split-expense-editor',
}: SplitExpenseEditorProps) {
  const { tokens } = useAppTheme();
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);

  const fmt = (minor: MoneyMinorUnits) =>
    MoneyFormatter.format(minor, {
      currencyCode,
      grouping: numberGrouping,
      decimalSeparator,
      symbolPlacement: currencySymbolPlacement,
    });

  const evaluation = useMemo(
    () =>
      evaluateSplitDraftRows({
        rows,
        parentAmountMinor,
        currencyCode,
        formatAmount: (minor, code) =>
          MoneyFormatter.format(minor, {
            currencyCode: code,
            grouping: numberGrouping,
            decimalSeparator,
            symbolPlacement: currencySymbolPlacement,
          }),
      }),
    [rows, parentAmountMinor, currencyCode, numberGrouping, decimalSeparator, currencySymbolPlacement]
  );

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const editingRow = rows.find((r) => r.key === editingRowKey) ?? null;

  const updateRow = (key: string, patch: Partial<SplitDraftRow>) => {
    onChangeRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: string) => {
    if (rows.length <= 2) return;
    onChangeRows(rows.filter((row) => row.key !== key));
  };

  const addRow = () => {
    const nextRow = createEmptySplitDraftRow(rows.length + 1);
    onChangeRows([...rows, nextRow]);
  };

  const totalSplitDisplay =
    evaluation.totalSplitBig <= BigInt(Number.MAX_SAFE_INTEGER)
      ? fmt(toMoneyMinorUnits(Number(evaluation.totalSplitBig)))
      : 'Overflow';

  const statusInfo = (() => {
    if (parentAmountMinor === null || parentAmountMinor <= 0) {
      return {
        label: 'Enter total',
        tone: 'neutral' as const,
        helper: 'Enter parent amount above to balance splits.',
      };
    }
    if (evaluation.remainingBig === 0n && Object.keys(evaluation.rowErrors).length === 0) {
      return {
        label: 'Matched',
        tone: 'success' as const,
        helper: `Exact match: ${fmt(parentAmountMinor)}`,
      };
    }
    if ((evaluation.remainingBig ?? 0n) > 0n) {
      const rem = toMoneyMinorUnits(Number(evaluation.remainingBig ?? 0n));
      return {
        label: `Remaining ${fmt(rem)}`,
        tone: 'warning' as const,
        helper: `Allocate ${fmt(rem)} more to match ${fmt(parentAmountMinor)}.`,
      };
    }
    const over = toMoneyMinorUnits(Number(-(evaluation.remainingBig ?? 0n)));
    return {
      label: `Over by ${fmt(over)}`,
      tone: 'danger' as const,
      helper: `Reduce splits by ${fmt(over)} to match ${fmt(parentAmountMinor)}.`,
    };
  })();

  return (
    <View testID={testID} style={styles.container}>
      <View
        style={[
          styles.summaryBox,
          {
            backgroundColor: tokens.colors.surfaceAlt,
            borderColor: tokens.colors.border,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View style={styles.summaryTitleCol}>
            <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
              Split Total: {totalSplitDisplay}
            </Text>
            <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>
              {statusInfo.helper}
            </Text>
          </View>
          <StatusPill label={statusInfo.label} tone={statusInfo.tone} />
        </View>
      </View>

      {rows.map((row, index) => {
        const cat = row.categoryId ? categoryById.get(row.categoryId) ?? null : null;
        const sub = row.subcategoryId ? categoryById.get(row.subcategoryId) ?? null : null;
        const rowErr = submitAttempted ? evaluation.rowErrors[row.key] : undefined;

        return (
          <View
            key={row.key}
            testID={`${testID}-row-${index}`}
            style={[
              styles.rowCard,
              {
                backgroundColor: tokens.colors.surface,
                borderColor: rowErr ? tokens.colors.error : tokens.colors.border,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.rowHeader}>
              <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700', fontSize: 13 }}>
                Split #{index + 1}
              </Text>
              <IconButton
                testID={`${testID}-remove-${index}`}
                icon="close"
                size={18}
                accessibilityLabel={`Remove split ${index + 1}`}
                disabled={rows.length <= 2}
                onPress={() => removeRow(row.key)}
              />
            </View>

            <Pressable
              testID={`${testID}-cat-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Split ${index + 1} Category`}
              onPress={() => setEditingRowKey(row.key)}
              style={[
                styles.pickerBtn,
                {
                  minHeight: tokens.minTouchTargetDp,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.inputBackground,
                },
              ]}
            >
              <AppIcon
                name={(cat?.iconName as AppIconName | undefined) ?? 'category'}
                size={18}
                color={cat?.colorHex ?? tokens.colors.textMuted}
              />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: cat ? tokens.colors.textPrimary : tokens.colors.textMuted,
                  fontSize: tokens.typography.bodyMd.fontSize,
                  fontWeight: cat ? '600' : '400',
                }}
              >
                {cat ? (sub ? `${cat.name} / ${sub.name}` : cat.name) : 'Select expense category *'}
              </Text>
              {cat?.isArchived || sub?.isArchived ? (
                <StatusPill label="(Archived)" tone="neutral" />
              ) : null}
              <AppIcon name="chevronRight" size={16} color={tokens.colors.textMuted} />
            </Pressable>

            <AmountInput
              testID={`${testID}-amount-${index}`}
              label={`Split #${index + 1} Amount *`}
              variant="inline"
              currencyCode={currencyCode}
              value={row.amountText}
              onChangeText={(text) => updateRow(row.key, { amountText: text })}
            />

            <AppInput
              testID={`${testID}-note-${index}`}
              label="Line Note (Optional)"
              value={row.note}
              onChangeText={(text) => updateRow(row.key, { note: text })}
              placeholder="e.g., Fresh produce, cleaning supplies"
              maxLength={200}
            />

            {rowErr ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  color: tokens.colors.error,
                  fontSize: tokens.typography.captionSm.fontSize,
                  fontWeight: '600',
                }}
              >
                {rowErr}
              </Text>
            ) : null}
          </View>
        );
      })}

      <AppButton
        testID={`${testID}-add-row`}
        title="+ Add Split Row"
        variant="secondary"
        onPress={addRow}
      />

      {submitAttempted && evaluation.summaryError ? (
        <Text
          testID={`${testID}-summary-error`}
          accessibilityLiveRegion="polite"
          style={{
            color: tokens.colors.error,
            fontSize: tokens.typography.captionSm.fontSize,
            fontWeight: '600',
          }}
        >
          {evaluation.summaryError}
        </Text>
      ) : null}

      <CategorySelectorSheet
        testID={`${testID}-category-sheet`}
        visible={editingRow !== null}
        txType="EXPENSE"
        tree={categoryTree}
        selectedCategoryId={editingRow?.categoryId || null}
        selectedSubcategoryId={editingRow?.subcategoryId || null}
        onSelect={(res) => {
          if (editingRow) {
            updateRow(editingRow.key, {
              categoryId: res.categoryId,
              subcategoryId: res.subcategoryId ?? '',
            });
          }
          setEditingRowKey(null);
        }}
        onClose={() => setEditingRowKey(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  summaryBox: { borderWidth: 1, padding: 12 },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  summaryTitleCol: { flex: 1, gap: 2 },
  rowCard: { borderWidth: 1, padding: 12, gap: 10 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerBtn: {
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
