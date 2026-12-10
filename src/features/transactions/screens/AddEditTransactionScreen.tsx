import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { CategorySelectorSheet } from '@features/categories/components/CategorySelectorSheet';
import {
  buildCategoryTree,
  type CategoryRecord,
} from '@features/categories/domain/CategoryPolicy';
import { TagSelectorSheet } from '@features/tags/components/TagSelectorSheet';
import type { TagRecord } from '@features/tags/domain/TagPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AmountInput,
  AppButton,
  AppIcon,
  type AppIconName,
  AppInput,
  ConfirmationModal,
  DatePickerField,
  EmptyState,
  GradientHeader,
  ListCard,
  PageSurface,
  StateBanner,
  StatusPill,
  TimePickerField,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  buildTransactionFormSchema,
  detectTransferConfirmations,
  formatMinorUnitsForInput,
  nowLocalTimeHHmm,
  type TransactionFormValues,
  type TransferConfirmationRequirement,
  type UserEditableTxType,
} from '../domain/TransactionPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditTransaction'>;

const TX_TYPE_CARDS: readonly {
  readonly type: UserEditableTxType;
  readonly label: string;
  readonly icon: AppIconName;
}[] = [
  { type: 'EXPENSE', label: 'Expense', icon: 'tag' },
  { type: 'INCOME', label: 'Income', icon: 'wallet' },
  { type: 'TRANSFER', label: 'Transfer', icon: 'transactions' },
];

export function AddEditTransactionScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const params = route.params;
  const mode = params?.mode ?? 'CREATE';
  const isEdit = mode === 'EDIT' && Boolean(params?.transactionId);
  const isDuplicate = mode === 'DUPLICATE' && Boolean(params?.transactionId);

  const regional = useSessionStore((s) => s.preferences.regional);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);
  const [pendingConfirmations, setPendingConfirmations] = useState<
    TransferConfirmationRequirement[]
  >([]);
  const confirmedFlagsRef = useRef({ cashAdvance: false, overpayment: false });

  const initialDefaults: TransactionFormValues = useMemo(
    () => ({
      txType: params?.initialType ?? 'EXPENSE',
      amountText: '',
      accountId: params?.presetAccountId ?? '',
      toAccountId: params?.presetToAccountId ?? '',
      categoryId: '',
      subcategoryId: '',
      txDate: todayLocalDate(),
      txTime: nowLocalTimeHHmm(),
      title: params?.presetTitle ?? '',
      notes: '',
    }),
    [
      params?.initialType,
      params?.presetAccountId,
      params?.presetTitle,
      params?.presetToAccountId,
    ]
  );

  const [currencyForSchema, setCurrencyForSchema] = useState(regional.reportingCurrencyCode);
  const schema = useMemo(
    () => buildTransactionFormSchema(currencyForSchema),
    [currencyForSchema]
  );
  const form = useControlledForm<TransactionFormValues>(initialDefaults, schema);
  const resetFormRef = useRef(form.resetForm);
  resetFormRef.current = form.resetForm;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { accountUseCases, categoryUseCases, tagUseCases, txUseCases } =
          getAppContainer().ledger;
        const [allAccounts, allCategories, allTags, sourceDetail] = await Promise.all([
          accountUseCases.listAccounts({ includeArchived: true }),
          categoryUseCases.listCategories({ includeArchived: true }),
          tagUseCases.listTags(),
          (isEdit || isDuplicate) && params?.transactionId
            ? txUseCases.getTransactionDetails(params.transactionId)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;

        setAccounts(allAccounts);
        setCategories(allCategories);
        setTags(allTags);

        const activeAccounts = allAccounts.filter((a) => !a.isArchived);
        if (sourceDetail?.transaction) {
          const tx = sourceDetail.transaction;
          const mappedType: UserEditableTxType =
            tx.txType === 'INCOME' || tx.txType === 'TRANSFER' ? tx.txType : 'EXPENSE';
          setCurrencyForSchema(tx.currencyCode);
          setSelectedTagIds(tx.tags.map((t) => t.id));
          if (tx.notes) setNotesExpanded(true);
          resetFormRef.current({
            txType: mappedType,
            amountText: formatMinorUnitsForInput(tx.amountMinor, tx.currencyCode),
            accountId: tx.accountId,
            toAccountId: tx.toAccountId ?? '',
            categoryId: tx.categoryId ?? '',
            subcategoryId: tx.subcategoryId ?? '',
            txDate: isEdit ? tx.txDate : todayLocalDate(),
            txTime: isEdit ? tx.txTime : nowLocalTimeHHmm(),
            title: tx.title ?? '',
            notes: tx.notes ?? '',
          });
        } else {
          const presetTo = activeAccounts.find((a) => a.id === params?.presetToAccountId) ?? null;
          const preferredLiquid =
            activeAccounts.find(
              (a) =>
                a.id !== params?.presetToAccountId &&
                a.accountType !== 'CREDIT_CARD' &&
                (!presetTo || a.currencyCode === presetTo.currencyCode)
            ) ??
            activeAccounts.find((a) => a.id !== params?.presetToAccountId) ??
            null;
          const defaultSourceId = params?.presetAccountId ?? preferredLiquid?.id ?? activeAccounts[0]?.id ?? '';
          const defaultAccount = activeAccounts.find((a) => a.id === defaultSourceId);
          const effectiveCurrency =
            presetTo?.currencyCode ??
            defaultAccount?.currencyCode ??
            regional.reportingCurrencyCode;
          setCurrencyForSchema(effectiveCurrency);
          resetFormRef.current({
            ...initialDefaults,
            accountId: defaultSourceId,
            toAccountId: params?.presetToAccountId ?? '',
            amountText:
              params?.presetAmountMinor && params.presetAmountMinor > 0
                ? formatMinorUnitsForInput(
                    params.presetAmountMinor as MoneyMinorUnits,
                    effectiveCurrency
                  )
                : '',
          });
        }
        setLoadError(null);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load transaction form.');
        }
      } finally {
        if (!cancelled) {
          setHasLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    initialDefaults,
    isDuplicate,
    isEdit,
    params?.presetAccountId,
    params?.presetAmountMinor,
    params?.presetToAccountId,
    params?.transactionId,
    regional.reportingCurrencyCode,
  ]);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === form.values.accountId) ?? null,
    [accounts, form.values.accountId]
  );
  const destinationAccount = useMemo(
    () => accounts.find((a) => a.id === form.values.toAccountId) ?? null,
    [accounts, form.values.toAccountId]
  );

  useEffect(() => {
    if (activeAccount && activeAccount.currencyCode !== currencyForSchema) {
      setCurrencyForSchema(activeAccount.currencyCode);
    }
  }, [activeAccount, currencyForSchema]);

  const activeAccountsList = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const categoryTree = useMemo(
    () =>
      buildCategoryTree(categories, {
        txType: form.values.txType === 'INCOME' ? 'INCOME' : 'EXPENSE',
        includeArchived: false,
      }),
    [categories, form.values.txType]
  );

  const selectedCategoryRecord = useMemo(
    () => categories.find((c) => c.id === form.values.categoryId) ?? null,
    [categories, form.values.categoryId]
  );
  const selectedSubcategoryRecord = useMemo(
    () => categories.find((c) => c.id === form.values.subcategoryId) ?? null,
    [categories, form.values.subcategoryId]
  );

  const isCrossCurrencyTransfer =
    form.values.txType === 'TRANSFER' &&
    Boolean(activeAccount && destinationAccount && activeAccount.currencyCode !== destinationAccount.currencyCode);

  const handleRequestBack = useCallback(() => {
    if (dirty && !form.submitting) {
      setDiscardPromptOpen(true);
      return true;
    }
    navigation.goBack();
    return true;
  }, [dirty, form.submitting, navigation]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', handleRequestBack);
    return () => sub.remove();
  }, [handleRequestBack]);

  const fmtAmount = useCallback(
    (minor: MoneyMinorUnits, currencyCode: string) =>
      MoneyFormatter.format(minor, {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
      }),
    [regional.currencySymbolPlacement, regional.decimalSeparator, regional.numberGrouping]
  );

  const updateField = <K extends keyof TransactionFormValues>(
    field: K,
    value: TransactionFormValues[K]
  ) => {
    setDirty(true);
    form.setField(field, value);
  };

  const commitTransaction = async (confirmCashAdvance: boolean, confirmOverpayment: boolean) => {
    const parsed = form.validateAll();
    if (!parsed || form.submitting) return;

    form.setSubmitting(true);
    form.setSubmitError(null);
    try {
      const decimals = getCurrencyMinorUnitsDecimals(currencyForSchema);
      const amountMinor = toPositiveMinorUnits(
        parseMajorAmountToMinorUnits(parsed.amountText, decimals, false)
      );
      const { txUseCases } = getAppContainer().ledger;
      const payload = {
        txType: parsed.txType,
        amountMinor,
        accountId: parsed.accountId,
        toAccountId: parsed.txType === 'TRANSFER' ? parsed.toAccountId : null,
        categoryId: parsed.txType === 'TRANSFER' ? null : parsed.categoryId,
        subcategoryId:
          parsed.txType === 'TRANSFER' || !parsed.subcategoryId ? null : parsed.subcategoryId,
        txDate: parsed.txDate as LocalDate,
        txTime: parsed.txTime.trim(),
        title: parsed.title,
        notes: parsed.notes,
        tagIds: selectedTagIds,
        confirmCashAdvance,
        confirmOverpayment,
      };

      if (isEdit && params?.transactionId) {
        await txUseCases.updateTransaction(params.transactionId, payload);
      } else {
        await txUseCases.createTransaction(payload);
      }

      setDirty(false);
      navigation.goBack();
    } catch (err) {
      form.setSubmitError(
        err instanceof Error ? err.message : 'Unable to save transaction.'
      );
    } finally {
      form.setSubmitting(false);
    }
  };

  const handleSavePress = async () => {
    Keyboard.dismiss();
    const parsed = form.validateAll();
    if (!parsed || form.submitting) return;

    if (parsed.txType === 'TRANSFER') {
      if (!activeAccount || !destinationAccount) {
        form.setSubmitError('Select both source and destination accounts.');
        return;
      }
      if (isCrossCurrencyTransfer) {
        form.setSubmitError(
          `Cross-currency transfer (${activeAccount.currencyCode} -> ${destinationAccount.currencyCode}) requires PHASE-04 FX rates and is unavailable in v1 core ledger.`
        );
        return;
      }
      const decimals = getCurrencyMinorUnitsDecimals(currencyForSchema);
      const amountMinor = toPositiveMinorUnits(
        parseMajorAmountToMinorUnits(parsed.amountText, decimals, false)
      );
      const confirmations = detectTransferConfirmations(
        activeAccount,
        destinationAccount,
        amountMinor,
        fmtAmount
      );
      if (confirmations.length > 0) {
        confirmedFlagsRef.current = { cashAdvance: false, overpayment: false };
        setPendingConfirmations(confirmations);
        return;
      }
    }

    await commitTransaction(false, false);
  };

  const currentConfirm = pendingConfirmations[0] ?? null;

  const handleConfirmNext = async () => {
    if (!currentConfirm) return;
    if (currentConfirm.kind === 'CASH_ADVANCE') {
      confirmedFlagsRef.current.cashAdvance = true;
    }
    if (currentConfirm.kind === 'CARD_OVERPAYMENT') {
      confirmedFlagsRef.current.overpayment = true;
    }
    const remaining = pendingConfirmations.slice(1);
    setPendingConfirmations(remaining);
    if (remaining.length === 0) {
      await commitTransaction(
        confirmedFlagsRef.current.cashAdvance,
        confirmedFlagsRef.current.overpayment
      );
    }
  };

  const handleQuickCreateTag = async (name: string, colorHex: string) => {
    const created = await getAppContainer().ledger.tagUseCases.createTag({ name, colorHex });
    setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    return created;
  };

  const headerTitle = isEdit
    ? 'Edit Transaction'
    : isDuplicate
      ? 'Duplicate Transaction'
      : params?.presetToAccountId
        ? 'Pay Credit Card'
        : 'Add Transaction';

  const ctaTitle =
    form.values.txType === 'INCOME'
      ? isEdit
        ? 'Save Income Changes'
        : 'Save Income'
      : form.values.txType === 'TRANSFER'
        ? isEdit
          ? 'Save Transfer Changes'
          : 'Save Transfer'
        : isEdit
          ? 'Save Expense Changes'
          : 'Save Expense';

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader title={headerTitle} onBack={handleRequestBack} includeTopSafeArea />

      <PageSurface safeBottom keyboardAware>
        {loadError ? (
          <StateBanner kind="error" title="Unable to initialize form" description={loadError} />
        ) : null}

        {hasLoaded && activeAccountsList.length === 0 ? (
          <EmptyState
            icon="bank"
            title="Create an account first"
            description="Add a bank account, cash wallet, or credit card before recording transactions."
            actionLabel="Add Account"
            onAction={() => navigation.navigate('AddEditAccount')}
          />
        ) : (
          <>
            {/* Top Type Selector */}
            <View testID="tx-type-selector" style={styles.typeRow}>
              {TX_TYPE_CARDS.map((card) => {
                const selected = form.values.txType === card.type;
                const tintColor =
                  card.type === 'INCOME'
                    ? tokens.colors.income
                    : card.type === 'TRANSFER'
                      ? tokens.colors.transfer
                      : tokens.colors.expense;
                const softBg =
                  card.type === 'INCOME'
                    ? tokens.colors.incomeBg
                    : card.type === 'TRANSFER'
                      ? tokens.colors.transferBg
                      : tokens.colors.expenseBg;

                return (
                  <Pressable
                    key={card.type}
                    testID={`tx-type-${card.type.toLowerCase()}`}
                    accessibilityRole="button"
                    accessibilityLabel={card.label}
                    accessibilityState={{ selected, disabled: isEdit }}
                    disabled={isEdit}
                    onPress={() => {
                      updateField('txType', card.type);
                      updateField('categoryId', '');
                      updateField('subcategoryId', '');
                    }}
                    style={[
                      styles.typeCard,
                      {
                        borderRadius: tokens.radius.lg,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? tintColor : tokens.colors.border,
                        backgroundColor: selected ? softBg : tokens.colors.surface,
                        opacity: isEdit && !selected ? 0.45 : 1,
                      },
                    ]}
                  >
                    <AppIcon
                      name={card.icon}
                      size={18}
                      color={selected ? tintColor : tokens.colors.textMuted}
                    />
                    <Text
                      style={{
                        color: selected ? tintColor : tokens.colors.textPrimary,
                        fontSize: tokens.typography.labelMd.fontSize,
                        fontWeight: '700',
                      }}
                    >
                      {card.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {form.submitError ? (
              <StateBanner kind="error" title="Could not save transaction" description={form.submitError} />
            ) : null}

            <ListCard>
              <View style={styles.formGap}>
                <AmountInput
                  testID="tx-amount-input"
                  label="Amount *"
                  value={form.values.amountText}
                  onChangeText={(txt) => updateField('amountText', txt)}
                  currencyCode={currencyForSchema}
                  variant="hero"
                  error={form.errors.amountText}
                />

                {form.values.txType === 'TRANSFER' ? (
                  <>
                    <AccountSelectorField
                      testID="tx-from-account-selector"
                      label="From Account *"
                      accounts={accounts}
                      selectedAccountId={form.values.accountId || null}
                      onSelectAccount={(acc) => updateField('accountId', acc.id)}
                      errorText={form.errors.accountId}
                    />
                    <AccountSelectorField
                      testID="tx-to-account-selector"
                      label="To Account *"
                      accounts={accounts}
                      selectedAccountId={form.values.toAccountId || null}
                      onSelectAccount={(acc) => updateField('toAccountId', acc.id)}
                      errorText={form.errors.toAccountId}
                    />
                    {isCrossCurrencyTransfer && activeAccount && destinationAccount ? (
                      <StateBanner
                        kind="warning"
                        title="Cross-currency FX unavailable"
                        description={`${activeAccount.currencyCode} -> ${destinationAccount.currencyCode} transfers require PHASE-04 multi-currency FX rates. Select accounts in the same currency.`}
                      />
                    ) : null}
                  </>
                ) : (
                  <>
                    <View>
                      <Text
                        style={{
                          color: form.errors.categoryId
                            ? tokens.colors.error
                            : tokens.colors.textSecondary,
                          fontSize: tokens.typography.labelMd.fontSize,
                          fontWeight: '600',
                          marginBottom: tokens.spacing.xs,
                        }}
                      >
                        Category *
                      </Text>
                      <Pressable
                        testID="tx-category-selector-btn"
                        accessibilityRole="button"
                        accessibilityLabel="Category *"
                        onPress={() => setCategorySheetOpen(true)}
                        style={[
                          styles.pickerBox,
                          {
                            minHeight: tokens.minTouchTargetDp,
                            borderColor: form.errors.categoryId
                              ? tokens.colors.error
                              : tokens.colors.border,
                            borderRadius: tokens.radius.md,
                            backgroundColor: tokens.colors.inputBackground,
                          },
                        ]}
                      >
                        <AppIcon
                          name={
                            (selectedCategoryRecord?.iconName as AppIconName | undefined) ?? 'category'
                          }
                          size={18}
                          color={selectedCategoryRecord?.colorHex ?? tokens.colors.textMuted}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            flex: 1,
                            color: selectedCategoryRecord
                              ? tokens.colors.textPrimary
                              : tokens.colors.textMuted,
                            fontSize: tokens.typography.bodyLg.fontSize,
                            fontWeight: selectedCategoryRecord ? '600' : '400',
                          }}
                        >
                          {selectedCategoryRecord
                            ? selectedSubcategoryRecord
                              ? `${selectedCategoryRecord.name} / ${selectedSubcategoryRecord.name}`
                              : selectedCategoryRecord.name
                            : `Select ${form.values.txType.toLowerCase()} category`}
                        </Text>
                        {selectedCategoryRecord?.isArchived || selectedSubcategoryRecord?.isArchived ? (
                          <StatusPill label="(Archived)" tone="neutral" />
                        ) : null}
                        <AppIcon name="chevronRight" size={18} color={tokens.colors.textMuted} />
                      </Pressable>
                      {form.errors.categoryId ? (
                        <Text
                          accessibilityLiveRegion="polite"
                          style={{
                            color: tokens.colors.error,
                            fontSize: tokens.typography.captionSm.fontSize,
                            marginTop: 4,
                          }}
                        >
                          {form.errors.categoryId}
                        </Text>
                      ) : null}
                    </View>

                    <AccountSelectorField
                      testID="tx-account-selector"
                      label={form.values.txType === 'INCOME' ? 'Received Into *' : 'Paid From *'}
                      accounts={accounts}
                      selectedAccountId={form.values.accountId || null}
                      onSelectAccount={(acc) => updateField('accountId', acc.id)}
                      errorText={form.errors.accountId}
                    />
                  </>
                )}

                <DatePickerField
                  testID="tx-date-picker"
                  label="Transaction Date *"
                  value={form.values.txDate}
                  onChange={(d) => updateField('txDate', d)}
                  dateFormat={regional.dateFormat}
                />

                <TimePickerField
                  testID="tx-time-picker"
                  label="Transaction Time *"
                  value={form.values.txTime}
                  onChange={(t) => updateField('txTime', t)}
                  timeFormat={regional.timeFormat}
                />

                <AppInput
                  testID="tx-title-input"
                  label="Description (Optional)"
                  value={form.values.title}
                  onChangeText={(txt) => updateField('title', txt)}
                  placeholder={
                    form.values.txType === 'TRANSFER'
                      ? 'e.g. Monthly Credit Card Payment'
                      : 'e.g. Grocery run or Monthly Salary'
                  }
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                  maxLength={200}
                  error={form.errors.title}
                />

                <View style={styles.metaStrip}>
                  <Pressable
                    testID="tx-tags-picker-btn"
                    accessibilityRole="button"
                    accessibilityLabel={`Select Tags, ${selectedTagIds.length} selected`}
                    onPress={() => setTagSheetOpen(true)}
                    style={[
                      styles.metaPill,
                      {
                        minHeight: 42,
                        borderRadius: tokens.radius.pill,
                        borderColor: tokens.colors.border,
                        backgroundColor:
                          selectedTagIds.length > 0
                            ? tokens.colors.primarySoft
                            : tokens.colors.surfaceAlt,
                      },
                    ]}
                  >
                    <AppIcon name="tag" size={16} color={tokens.colors.primary} />
                    <Text style={{ color: tokens.colors.primary, fontWeight: '600', fontSize: 13 }}>
                      {selectedTagIds.length > 0 ? `# Tags (${selectedTagIds.length})` : '# Tags'}
                    </Text>
                  </Pressable>

                  <Pressable
                    testID="tx-notes-toggle-btn"
                    accessibilityRole="button"
                    onPress={() => setNotesExpanded((prev) => !prev)}
                    style={[
                      styles.metaPill,
                      {
                        minHeight: 42,
                        borderRadius: tokens.radius.pill,
                        borderColor: tokens.colors.border,
                        backgroundColor: notesExpanded
                          ? tokens.colors.primarySoft
                          : tokens.colors.surfaceAlt,
                      },
                    ]}
                  >
                    <AppIcon name="fileText" size={16} color={tokens.colors.primary} />
                    <Text style={{ color: tokens.colors.primary, fontWeight: '600', fontSize: 13 }}>
                      {notesExpanded ? 'Hide Notes' : '+ Note'}
                    </Text>
                  </Pressable>
                </View>

                {selectedTagIds.length > 0 ? (
                  <View style={styles.tagChipsRow}>
                    {selectedTagIds.map((tagId) => {
                      const tag = tags.find((t) => t.id === tagId);
                      if (!tag) return null;
                      return (
                        <StatusPill key={tag.id} label={`#${tag.name}`} tone="info" />
                      );
                    })}
                  </View>
                ) : null}

                {notesExpanded ? (
                  <AppInput
                    testID="tx-notes-input"
                    label="Notes (Optional)"
                    value={form.values.notes}
                    onChangeText={(txt) => updateField('notes', txt)}
                    placeholder="Optional receipt details or memo..."
                    multiline
                    maxLength={1000}
                    error={form.errors.notes}
                  />
                ) : null}
              </View>
            </ListCard>

            <AppButton
              testID="tx-save-button"
              title={ctaTitle}
              onPress={() => {
                handleSavePress().catch(() => undefined);
              }}
              loading={form.submitting}
              disabled={form.submitting || isCrossCurrencyTransfer}
            />
          </>
        )}
      </PageSurface>

      <CategorySelectorSheet
        visible={categorySheetOpen}
        txType={form.values.txType === 'INCOME' ? 'INCOME' : 'EXPENSE'}
        tree={categoryTree}
        selectedCategoryId={form.values.categoryId || null}
        selectedSubcategoryId={form.values.subcategoryId || null}
        onSelect={(res) => {
          updateField('categoryId', res.categoryId);
          updateField('subcategoryId', res.subcategoryId ?? '');
          setCategorySheetOpen(false);
        }}
        onClose={() => setCategorySheetOpen(false)}
        testID="tx-category-sheet"
      />

      <TagSelectorSheet
        visible={tagSheetOpen}
        tags={tags}
        selectedTagIds={selectedTagIds}
        onChangeSelectedTagIds={(next) => {
          setDirty(true);
          setSelectedTagIds(next);
        }}
        onCreateTag={handleQuickCreateTag}
        onClose={() => setTagSheetOpen(false)}
        testID="tx-tag-sheet"
      />

      <ConfirmationModal
        visible={discardPromptOpen}
        tone="warning"
        title="Discard unsaved changes?"
        description="Your entered transaction details have not been saved yet."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        onConfirm={() => {
          setDiscardPromptOpen(false);
          navigation.goBack();
        }}
        onCancel={() => setDiscardPromptOpen(false)}
      />

      <ConfirmationModal
        visible={Boolean(currentConfirm)}
        tone="warning"
        title={currentConfirm?.title ?? ''}
        description={currentConfirm?.description ?? ''}
        confirmLabel="Confirm & Save"
        cancelLabel="Cancel"
        onConfirm={() => {
          handleConfirmNext().catch(() => undefined);
        }}
        onCancel={() => setPendingConfirmations([])}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeCard: {
    flex: 1,
    minHeight: 62,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  formGap: { gap: 14 },
  pickerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
  },
  metaStrip: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  tagChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
