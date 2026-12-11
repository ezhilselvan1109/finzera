import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  convertMinorUnitsByRate,
  getCurrencyMinorUnitsDecimals,
  parseExchangeRateString,
  parseMajorAmountToMinorUnits,
  toNonNegativeMinorUnits,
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
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  AttachmentFullscreenModal,
  type PreviewableAttachment,
} from '@features/attachments/components/AttachmentFullscreenModal';
import {
  TransactionAttachmentsCard,
  type DisplayTransactionAttachment,
} from '@features/attachments/components/TransactionAttachmentsCard';
import { validateAttachmentSizeBytes } from '@features/attachments/domain/AttachmentPolicy';
import type { PickedReceiptAsset } from '@infra/storage/AttachmentStoragePort';
import {
  calculateCrossCurrencyTransfer,
  formatRationalRateDecimal,
  resolveCurrentValuationRate,
  resolveHistoricalExactDateRate,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import { TagSelectorSheet } from '@features/tags/components/TagSelectorSheet';
import type { TagRecord } from '@features/tags/domain/TagPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AmountInput,
  AppButton,
  AppIcon,
  type AppIconName,
  AppInput,
  AppSwitch,
  ConfirmationModal,
  DatePickerField,
  EmptyState,
  FxConversionBanner,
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
  createEmptySplitDraftRow,
  evaluateSplitDraftRows,
  SplitExpenseEditor,
  type SplitDraftRow,
} from '../components/SplitExpenseEditor';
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
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [manualFxSheetOpen, setManualFxSheetOpen] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [fxInputMode, setFxInputMode] = useState<'AUTO' | 'RATE' | 'TO_AMOUNT'>('AUTO');
  const [fxRateText, setFxRateText] = useState('');
  const [toAmountText, setToAmountText] = useState('');
  const [feeText, setFeeText] = useState('');
  const [feeExpanded, setFeeExpanded] = useState(false);
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitDraftRow[]>(() => [
    createEmptySplitDraftRow(1),
    createEmptySplitDraftRow(2),
  ]);
  const [splitSubmitAttempted, setSplitSubmitAttempted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);
  const [pendingConfirmations, setPendingConfirmations] = useState<
    TransferConfirmationRequirement[]
  >([]);
  const confirmedFlagsRef = useRef({ cashAdvance: false, overpayment: false });
  const [attachments, setAttachments] = useState<DisplayTransactionAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);

  const initialDefaults: TransactionFormValues = useMemo(
    () => ({
      txType: params?.initialType ?? 'EXPENSE',
      amountText: '',
      accountId: params?.presetAccountId ?? '',
      toAccountId: params?.presetToAccountId ?? '',
      categoryId: '',
      subcategoryId: '',
      txDate: params?.presetDate ?? todayLocalDate(),
      txTime: nowLocalTimeHHmm(),
      title: params?.presetTitle ?? '',
      notes: '',
    }),
    [
      params?.initialType,
      params?.presetAccountId,
      params?.presetDate,
      params?.presetTitle,
      params?.presetToAccountId,
    ]
  );

  const [currencyForSchema, setCurrencyForSchema] = useState(regional.reportingCurrencyCode);
  const schema = useMemo(
    () => buildTransactionFormSchema(currencyForSchema, { isSplit: isSplitMode }),
    [currencyForSchema, isSplitMode]
  );
  const form = useControlledForm<TransactionFormValues>(initialDefaults, schema);
  const resetFormRef = useRef(form.resetForm);
  resetFormRef.current = form.resetForm;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { accountUseCases, categoryUseCases, tagUseCases, txUseCases, fxUseCases } =
          getAppContainer().ledger;
        const [allAccounts, allCategories, allTags, allFxRates, sourceDetail] = await Promise.all([
          accountUseCases.listAccounts({ includeArchived: true }),
          categoryUseCases.listCategories({ includeArchived: true }),
          tagUseCases.listTags(),
          fxUseCases.listRates(),
          (isEdit || isDuplicate) && params?.transactionId
            ? txUseCases.getTransactionDetails(params.transactionId)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;

        setAccounts(allAccounts);
        setCategories(allCategories);
        setTags(allTags);
        setFxRates(allFxRates);

        const activeAccounts = allAccounts.filter((a) => !a.isArchived);
        if (sourceDetail?.transaction) {
          const tx = sourceDetail.transaction;
          const mappedType: UserEditableTxType =
            tx.txType === 'INCOME' || tx.txType === 'TRANSFER' ? tx.txType : 'EXPENSE';
          setCurrencyForSchema(tx.currencyCode);
          setSelectedTagIds(tx.tags.map((t) => t.id));
          if (tx.notes) setNotesExpanded(true);
          if (tx.feeMinor && tx.feeMinor > 0) {
            setFeeExpanded(true);
            setFeeText(formatMinorUnitsForInput(tx.feeMinor, tx.feeCurrencyCode ?? tx.currencyCode));
          }
          if (
            tx.txType === 'TRANSFER' &&
            tx.toAmountMinor &&
            tx.toCurrencyCode &&
            tx.currencyCode !== tx.toCurrencyCode
          ) {
            setToAmountText(formatMinorUnitsForInput(tx.toAmountMinor, tx.toCurrencyCode));
            setFxInputMode('TO_AMOUNT');
          } else if (
            tx.fxSnapshot.appliedFxNumerator &&
            tx.fxSnapshot.appliedFxDenominator &&
            tx.fxSnapshot.fxSource === 'MANUAL' &&
            tx.currencyCode !== regional.reportingCurrencyCode
          ) {
            setFxRateText(
              formatRationalRateDecimal(
                BigInt(tx.fxSnapshot.appliedFxNumerator),
                BigInt(tx.fxSnapshot.appliedFxDenominator),
                Math.max(4, tx.fxSnapshot.fxRateScale ?? 4)
              )
            );
            setFxInputMode('RATE');
          }
          if (tx.txType === 'EXPENSE' && tx.isSplit && tx.splits.length > 0) {
            setIsSplitMode(true);
            setSplitRows(
              tx.splits.map((s) => ({
                key: s.id,
                categoryId: s.categoryId,
                subcategoryId: s.subcategoryId ?? '',
                amountText: formatMinorUnitsForInput(s.amountMinor, tx.currencyCode),
                note: s.note ?? '',
              }))
            );
          } else {
            setIsSplitMode(false);
          }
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
          if (isEdit && params?.transactionId) {
            const loadedAtts = await getAppContainer().ledger.attachmentUseCases.listForTransaction(
              params.transactionId
            );
            if (!cancelled) {
              setAttachments(
                loadedAtts.map((a) => ({
                  id: a.id,
                  fileName: a.fileName,
                  mimeType: a.mimeType,
                  fileSizeBytes: a.fileSizeBytes,
                  integrityStatus: a.integrityStatus,
                  localUri: a.localUri,
                }))
              );
            }
          }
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
          setIsSplitMode(false);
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

  const parsedSourceAmountMinor = useMemo(() => {
    try {
      const dec = getCurrencyMinorUnitsDecimals(currencyForSchema);
      return toPositiveMinorUnits(parseMajorAmountToMinorUnits(form.values.amountText, dec, false));
    } catch {
      return null;
    }
  }, [currencyForSchema, form.values.amountText]);

  const splitEvaluation = useMemo(() => {
    if (!(form.values.txType === 'EXPENSE' && isSplitMode)) {
      return null;
    }
    return evaluateSplitDraftRows({
      rows: splitRows,
      parentAmountMinor: parsedSourceAmountMinor,
      currencyCode: currencyForSchema,
      formatAmount: fmtAmount,
    });
  }, [
    currencyForSchema,
    fmtAmount,
    form.values.txType,
    isSplitMode,
    parsedSourceAmountMinor,
    splitRows,
  ]);

  const feeEvaluation = useMemo(() => {
    const trimmed = feeText.trim();
    if (!trimmed) {
      return { feeMinor: null as MoneyMinorUnits | null, error: null as string | null };
    }
    try {
      const dec = getCurrencyMinorUnitsDecimals(currencyForSchema);
      const parsed = toNonNegativeMinorUnits(parseMajorAmountToMinorUnits(trimmed, dec, false));
      return { feeMinor: parsed > 0 ? parsed : null, error: null };
    } catch (err) {
      return {
        feeMinor: null,
        error: err instanceof Error ? err.message : 'Enter a valid non-negative transfer fee.',
      };
    }
  }, [currencyForSchema, feeText]);

  const crossCurrencyPreview = useMemo(() => {
    if (!isCrossCurrencyTransfer || !activeAccount || !destinationAccount) {
      return null;
    }
    const nowUtc = nowUtcIso();
    const todayDate = todayLocalDate();
    const lookup =
      form.values.txDate < todayDate
        ? resolveHistoricalExactDateRate({
            fromCurrencyCode: activeAccount.currencyCode,
            toCurrencyCode: destinationAccount.currencyCode,
            effectiveDate: form.values.txDate,
            rates: fxRates,
            referenceNowUtc: nowUtc,
            allowProviderOnExactDate: true,
          })
        : resolveCurrentValuationRate({
            fromCurrencyCode: activeAccount.currencyCode,
            toCurrencyCode: destinationAccount.currencyCode,
            rates: fxRates,
            referenceNowUtc: nowUtc,
          });

    let fxRateError: string | null = null;
    let toAmountError: string | null = null;
    let parsedToMinor: MoneyMinorUnits | null = null;
    let parsedRateRatio: {
      numerator: bigint;
      denominator: bigint;
      rateScale: number;
    } | null = null;

    if (fxInputMode === 'TO_AMOUNT' && toAmountText.trim()) {
      try {
        const destDec = getCurrencyMinorUnitsDecimals(destinationAccount.currencyCode);
        parsedToMinor = toPositiveMinorUnits(
          parseMajorAmountToMinorUnits(toAmountText, destDec, false)
        );
      } catch (err) {
        toAmountError = err instanceof Error ? err.message : 'Enter a positive destination amount.';
      }
    } else if (fxInputMode === 'RATE' && fxRateText.trim()) {
      try {
        const parsed = parseExchangeRateString(fxRateText);
        const frac = fxRateText.trim().split('.')[1] ?? '';
        parsedRateRatio = {
          numerator: parsed.numerator,
          denominator: parsed.denominator,
          rateScale: frac.length,
        };
      } catch (err) {
        fxRateError = err instanceof Error ? err.message : 'Enter a valid positive exchange rate.';
      }
    }

    const activeRate = parsedRateRatio
      ? parsedRateRatio
      : lookup.available && fxInputMode !== 'TO_AMOUNT'
        ? {
            numerator: lookup.rateNumerator,
            denominator: lookup.rateDenominator,
            rateScale: lookup.rateScale,
          }
        : null;

    const hasValidSettlementInput =
      (fxInputMode === 'TO_AMOUNT' && parsedToMinor !== null && !toAmountError) ||
      (fxInputMode === 'RATE' && parsedRateRatio !== null && !fxRateError) ||
      (fxInputMode === 'AUTO' && lookup.available);

    let calc: ReturnType<typeof calculateCrossCurrencyTransfer> | null = null;
    if (parsedSourceAmountMinor && (parsedToMinor || activeRate)) {
      try {
        calc = calculateCrossCurrencyTransfer({
          fromCurrencyCode: activeAccount.currencyCode,
          toCurrencyCode: destinationAccount.currencyCode,
          fromAmountMinor: parsedSourceAmountMinor,
          explicitToAmountMinor: parsedToMinor,
          explicitRate: activeRate,
          feeMinor: feeEvaluation.feeMinor,
          feeCurrencyCode: activeAccount.currencyCode,
        });
      } catch {
        calc = null;
      }
    }

    const displayRate = calc
      ? `1 ${activeAccount.currencyCode} = ${formatRationalRateDecimal(
          calc.appliedFxNumerator,
          calc.appliedFxDenominator,
          6
        )} ${destinationAccount.currencyCode}`
      : activeRate
        ? `1 ${activeAccount.currencyCode} = ${formatRationalRateDecimal(
            activeRate.numerator,
            activeRate.denominator,
            6
          )} ${destinationAccount.currencyCode}`
        : undefined;

    return {
      lookup,
      calc,
      fxRateError,
      toAmountError,
      parsedToMinor,
      displayRate,
      hasValidSettlementInput,
      isBlocked: !hasValidSettlementInput || Boolean(feeEvaluation.error),
    };
  }, [
    activeAccount,
    destinationAccount,
    feeEvaluation.error,
    feeEvaluation.feeMinor,
    form.values.txDate,
    fxInputMode,
    fxRateText,
    fxRates,
    isCrossCurrencyTransfer,
    parsedSourceAmountMinor,
    toAmountText,
  ]);

  const foreignEntryPreview = useMemo(() => {
    if (
      form.values.txType === 'TRANSFER' ||
      !activeAccount ||
      activeAccount.currencyCode === regional.reportingCurrencyCode
    ) {
      return null;
    }
    const nowUtc = nowUtcIso();
    const todayDate = todayLocalDate();
    const lookup =
      form.values.txDate < todayDate
        ? resolveHistoricalExactDateRate({
            fromCurrencyCode: activeAccount.currencyCode,
            toCurrencyCode: regional.reportingCurrencyCode,
            effectiveDate: form.values.txDate,
            rates: fxRates,
            referenceNowUtc: nowUtc,
            allowProviderOnExactDate: true,
          })
        : resolveCurrentValuationRate({
            fromCurrencyCode: activeAccount.currencyCode,
            toCurrencyCode: regional.reportingCurrencyCode,
            rates: fxRates,
            referenceNowUtc: nowUtc,
          });

    let overrideError: string | null = null;
    let overrideParsed: { numerator: bigint; denominator: bigint } | null = null;
    if (fxRateText.trim()) {
      try {
        overrideParsed = parseExchangeRateString(fxRateText);
      } catch (err) {
        overrideError = err instanceof Error ? err.message : 'Enter a positive FX rate.';
      }
    }

    const activeRatio = overrideParsed
      ? overrideParsed
      : lookup.available
        ? { numerator: lookup.rateNumerator, denominator: lookup.rateDenominator }
        : null;

    let convertedMinor: MoneyMinorUnits | null = null;
    if (parsedSourceAmountMinor && activeRatio) {
      convertedMinor = convertMinorUnitsByRate(
        parsedSourceAmountMinor,
        getCurrencyMinorUnitsDecimals(activeAccount.currencyCode),
        getCurrencyMinorUnitsDecimals(regional.reportingCurrencyCode),
        activeRatio
      );
    }

    return {
      lookup,
      overrideError,
      activeRatio,
      convertedMinor,
    };
  }, [
    activeAccount,
    form.values.txDate,
    form.values.txType,
    fxRateText,
    fxRates,
    parsedSourceAmountMinor,
    regional.reportingCurrencyCode,
  ]);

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
      if (feeEvaluation.error) {
        form.setSubmitError(feeEvaluation.error);
        form.setSubmitting(false);
        return;
      }
      const isSplitExpense = parsed.txType === 'EXPENSE' && isSplitMode;
      if (isSplitExpense) {
        setSplitSubmitAttempted(true);
        if (!splitEvaluation || splitEvaluation.summaryError || splitEvaluation.parsedItems.length < 2) {
          form.setSubmitError(
            splitEvaluation?.summaryError ?? 'Complete all split rows so they equal total expense.'
          );
          form.setSubmitting(false);
          return;
        }
      }

      const { txUseCases } = getAppContainer().ledger;
      const payload = {
        txType: parsed.txType,
        amountMinor,
        toAmountMinor:
          parsed.txType === 'TRANSFER' && isCrossCurrencyTransfer && fxInputMode === 'TO_AMOUNT'
            ? (crossCurrencyPreview?.parsedToMinor ?? null)
            : null,
        feeMinor: parsed.txType === 'TRANSFER' ? feeEvaluation.feeMinor : null,
        manualFxRateText:
          (parsed.txType !== 'TRANSFER' && fxRateText.trim()) ||
          (parsed.txType === 'TRANSFER' && isCrossCurrencyTransfer && fxInputMode === 'RATE' && fxRateText.trim())
            ? fxRateText.trim()
            : null,
        accountId: parsed.accountId,
        toAccountId: parsed.txType === 'TRANSFER' ? parsed.toAccountId : null,
        categoryId: parsed.txType === 'TRANSFER' || isSplitExpense ? null : parsed.categoryId,
        subcategoryId:
          parsed.txType === 'TRANSFER' || isSplitExpense || !parsed.subcategoryId
            ? null
            : parsed.subcategoryId,
        isSplit: isSplitExpense,
        splits: isSplitExpense && splitEvaluation ? splitEvaluation.parsedItems : undefined,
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
        const created = await txUseCases.createTransaction(payload);
        const pendingAssets = attachments.filter((a) => Boolean(a.pendingAsset));
        if (pendingAssets.length > 0) {
          const { attachmentUseCases } = getAppContainer().ledger;
          for (const staged of pendingAssets) {
            if (staged.pendingAsset) {
              await attachmentUseCases.attachPickedAsset({
                transactionId: created.id,
                asset: staged.pendingAsset,
              });
            }
          }
        }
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
    if (form.values.txType === 'EXPENSE' && isSplitMode) {
      setSplitSubmitAttempted(true);
    }
    const parsed = form.validateAll();
    if (!parsed || form.submitting) return;
    if (
      parsed.txType === 'EXPENSE' &&
      isSplitMode &&
      (!splitEvaluation || splitEvaluation.summaryError || splitEvaluation.parsedItems.length < 2)
    ) {
      form.setSubmitError(
        splitEvaluation?.summaryError ?? 'Split amounts must equal the total expense amount.'
      );
      return;
    }

    if (parsed.txType === 'TRANSFER') {
      if (!activeAccount || !destinationAccount) {
        form.setSubmitError('Select both source and destination accounts.');
        return;
      }
      if (feeEvaluation.error) {
        form.setSubmitError(feeEvaluation.error);
        return;
      }
      if (isCrossCurrencyTransfer && crossCurrencyPreview?.isBlocked) {
        form.setSubmitError(
          crossCurrencyPreview.fxRateError ??
            crossCurrencyPreview.toAmountError ??
            `Enter a valid exchange rate or destination amount for ${activeAccount.currencyCode} -> ${destinationAccount.currencyCode} transfer.`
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
        fmtAmount,
        {
          toAmountMinor: isCrossCurrencyTransfer
            ? (crossCurrencyPreview?.calc?.toAmountMinor ?? crossCurrencyPreview?.parsedToMinor ?? null)
            : amountMinor,
          feeMinor: feeEvaluation.feeMinor,
        }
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

  const handleAttachSource = (source: 'CAMERA' | 'GALLERY' | 'DOCUMENT') => {
    setAttachmentError(null);
    const { attachmentUseCases } = getAppContainer().ledger;
    const pickerPromise =
      source === 'CAMERA'
        ? attachmentUseCases.captureFromCameraDraft()
        : source === 'GALLERY'
          ? attachmentUseCases.pickFromGalleryDraft()
          : attachmentUseCases.pickDocumentDraft();

    void pickerPromise
      .then(async (asset: PickedReceiptAsset | null) => {
        if (!asset) return;
        if (isEdit && params?.transactionId) {
          const saved = await attachmentUseCases.attachPickedAsset({
            transactionId: params.transactionId,
            asset,
          });
          setAttachments((prev) => [
            {
              id: saved.id,
              fileName: saved.fileName,
              mimeType: saved.mimeType,
              fileSizeBytes: saved.fileSizeBytes,
              integrityStatus: saved.integrityStatus,
              localUri: saved.localUri,
            },
            ...prev,
          ]);
          return;
        }
        if (asset.fileSizeBytes !== null) {
          validateAttachmentSizeBytes(asset.fileSizeBytes);
        }
        const fallbackName =
          source === 'CAMERA'
            ? 'Camera receipt'
            : source === 'GALLERY'
              ? 'Gallery receipt'
              : 'Document';
        const fallbackMime = source === 'DOCUMENT' ? 'application/pdf' : 'image/jpeg';
        const tempId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        setDirty(true);
        setAttachments((prev) => [
          {
            id: tempId,
            fileName: asset.fileName ?? fallbackName,
            mimeType: asset.mimeType ?? fallbackMime,
            fileSizeBytes: asset.fileSizeBytes ?? 1,
            integrityStatus: 'PENDING',
            localUri: asset.uri,
            pendingAsset: asset,
          },
          ...prev,
        ]);
      })
      .catch((err) =>
        setAttachmentError(err instanceof Error ? err.message : 'Unable to attach receipt.')
      );
  };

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
                      if (card.type !== 'EXPENSE') {
                        setIsSplitMode(false);
                        setSplitSubmitAttempted(false);
                      }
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
                    {isCrossCurrencyTransfer && activeAccount && destinationAccount && crossCurrencyPreview ? (
                      <View style={styles.fxSectionGap}>
                        <FxConversionBanner
                          testID="tx-transfer-fx-banner"
                          mode={crossCurrencyPreview.hasValidSettlementInput ? 'CONVERTED' : 'UNAVAILABLE'}
                          freshness={
                            fxInputMode === 'RATE' || fxInputMode === 'TO_AMOUNT'
                              ? 'MANUAL'
                              : crossCurrencyPreview.lookup.available
                                ? crossCurrencyPreview.lookup.freshness
                                : crossCurrencyPreview.lookup.reason === 'EXPIRED'
                                  ? 'EXPIRED'
                                  : undefined
                          }
                          title={
                            crossCurrencyPreview.hasValidSettlementInput
                              ? crossCurrencyPreview.calc
                                ? `Destination will receive ${fmtAmount(crossCurrencyPreview.calc.toAmountMinor, destinationAccount.currencyCode)}`
                                : `Cross-currency settlement ready (${activeAccount.currencyCode} -> ${destinationAccount.currencyCode})`
                              : `FX rate required for ${activeAccount.currencyCode} -> ${destinationAccount.currencyCode}`
                          }
                          rateSummaryText={crossCurrencyPreview.displayRate}
                          metaText={
                            crossCurrencyPreview.hasValidSettlementInput
                              ? crossCurrencyPreview.calc && crossCurrencyPreview.calc.feeMinor
                                ? `Total debit from ${activeAccount.name}: ${fmtAmount(crossCurrencyPreview.calc.totalSourceDebitMinor, activeAccount.currencyCode)}`
                                : 'Exact source & destination amounts are locked cleanly upon save.'
                              : 'Enter a manual FX rate or destination amount below, or store a manual rate first.'
                          }
                          onPressManualRate={() => setManualFxSheetOpen(true)}
                        />

                        <AppInput
                          testID="tx-fx-rate-input"
                          label={`Exchange Rate (1 ${activeAccount.currencyCode} = ? ${destinationAccount.currencyCode})`}
                          value={
                            fxInputMode === 'TO_AMOUNT' && crossCurrencyPreview.calc
                              ? formatRationalRateDecimal(
                                  crossCurrencyPreview.calc.appliedFxNumerator,
                                  crossCurrencyPreview.calc.appliedFxDenominator,
                                  6
                                )
                              : fxRateText
                          }
                          onChangeText={(txt) => {
                            setDirty(true);
                            setFxInputMode(txt.trim() ? 'RATE' : 'AUTO');
                            setFxRateText(txt);
                            if (txt.trim()) {
                              setToAmountText('');
                            }
                          }}
                          placeholder={
                            crossCurrencyPreview.lookup.available
                              ? formatRationalRateDecimal(
                                  crossCurrencyPreview.lookup.rateNumerator,
                                  crossCurrencyPreview.lookup.rateDenominator,
                                  6
                                )
                              : 'e.g. 84.50'
                          }
                          keyboardType="decimal-pad"
                          error={crossCurrencyPreview.fxRateError ?? undefined}
                        />

                        <AmountInput
                          testID="tx-to-amount-input"
                          label={`Destination Amount (${destinationAccount.currencyCode})`}
                          value={
                            fxInputMode === 'TO_AMOUNT'
                              ? toAmountText
                              : crossCurrencyPreview.calc
                                ? formatMinorUnitsForInput(
                                    crossCurrencyPreview.calc.toAmountMinor,
                                    destinationAccount.currencyCode
                                  )
                                : ''
                          }
                          onChangeText={(txt) => {
                            setDirty(true);
                            setFxInputMode(txt.trim() ? 'TO_AMOUNT' : 'AUTO');
                            setToAmountText(txt);
                          }}
                          currencyCode={destinationAccount.currencyCode}
                          error={crossCurrencyPreview.toAmountError ?? undefined}
                        />
                      </View>
                    ) : null}

                    {feeExpanded || feeText.trim().length > 0 || isCrossCurrencyTransfer ? (
                      <AmountInput
                        testID="tx-fee-input"
                        label={`Transfer Fee (Optional, ${activeAccount?.currencyCode ?? currencyForSchema})`}
                        value={feeText}
                        onChangeText={(txt) => {
                          setDirty(true);
                          setFeeText(txt);
                        }}
                        currencyCode={activeAccount?.currencyCode ?? currencyForSchema}
                        error={feeEvaluation.error ?? undefined}
                      />
                    ) : (
                      <Pressable
                        testID="tx-fee-toggle-btn"
                        accessibilityRole="button"
                        onPress={() => setFeeExpanded(true)}
                        style={[
                          styles.metaPill,
                          {
                            alignSelf: 'flex-start',
                            minHeight: 38,
                            borderRadius: tokens.radius.pill,
                            borderColor: tokens.colors.border,
                            backgroundColor: tokens.colors.surfaceAlt,
                          },
                        ]}
                      >
                        <AppIcon name="plus" size={14} color={tokens.colors.primary} />
                        <Text style={{ color: tokens.colors.primary, fontWeight: '600', fontSize: 13 }}>
                          + Transfer Fee
                        </Text>
                      </Pressable>
                    )}
                  </>
                ) : (
                  <>
                    {form.values.txType === 'EXPENSE' ? (
                      <AppSwitch
                        testID="tx-split-toggle"
                        label="Split across categories"
                        description="Divide this expense across 2 or more categories matching the exact total"
                        value={isSplitMode}
                        onValueChange={(next) => {
                          setDirty(true);
                          setIsSplitMode(next);
                          setSplitSubmitAttempted(false);
                          form.setSubmitError(null);
                          if (next) {
                            setSplitRows((prev) => {
                              if (prev.length >= 2) {
                                if (!prev[0].categoryId && form.values.categoryId) {
                                  return [
                                    {
                                      ...prev[0],
                                      categoryId: form.values.categoryId,
                                      subcategoryId: form.values.subcategoryId,
                                    },
                                    ...prev.slice(1),
                                  ];
                                }
                                return prev;
                              }
                              const first = createEmptySplitDraftRow(1);
                              return [
                                form.values.categoryId
                                  ? {
                                      ...first,
                                      categoryId: form.values.categoryId,
                                      subcategoryId: form.values.subcategoryId,
                                    }
                                  : first,
                                createEmptySplitDraftRow(2),
                              ];
                            });
                          }
                        }}
                      />
                    ) : null}

                    {form.values.txType === 'EXPENSE' && isSplitMode ? (
                      <SplitExpenseEditor
                        testID="tx-split-editor"
                        rows={splitRows}
                        onChangeRows={(nextRows) => {
                          setDirty(true);
                          setSplitRows(nextRows);
                        }}
                        parentAmountMinor={parsedSourceAmountMinor}
                        currencyCode={currencyForSchema}
                        categories={categories}
                        categoryTree={categoryTree}
                        numberGrouping={regional.numberGrouping}
                        decimalSeparator={regional.decimalSeparator}
                        currencySymbolPlacement={regional.currencySymbolPlacement}
                        submitAttempted={splitSubmitAttempted}
                      />
                    ) : (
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
                    )}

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

                {foreignEntryPreview && activeAccount ? (
                  <View style={styles.fxSectionGap}>
                    <FxConversionBanner
                      testID="tx-foreign-fx-banner"
                      mode={foreignEntryPreview.activeRatio ? 'CONVERTED' : 'UNAVAILABLE'}
                      freshness={
                        fxRateText.trim()
                          ? 'MANUAL'
                          : foreignEntryPreview.lookup.available
                            ? foreignEntryPreview.lookup.freshness
                            : foreignEntryPreview.lookup.reason === 'EXPIRED'
                              ? 'EXPIRED'
                              : undefined
                      }
                      title={
                        foreignEntryPreview.convertedMinor !== null
                          ? `Reporting snapshot: ≈ ${fmtAmount(foreignEntryPreview.convertedMinor, regional.reportingCurrencyCode)}`
                          : foreignEntryPreview.activeRatio
                            ? `FX snapshot ready (${activeAccount.currencyCode} -> ${regional.reportingCurrencyCode})`
                            : `No FX snapshot rate for ${activeAccount.currencyCode} -> ${regional.reportingCurrencyCode}`
                      }
                      rateSummaryText={
                        foreignEntryPreview.activeRatio
                          ? `1 ${activeAccount.currencyCode} = ${formatRationalRateDecimal(
                              foreignEntryPreview.activeRatio.numerator,
                              foreignEntryPreview.activeRatio.denominator,
                              6
                            )} ${regional.reportingCurrencyCode}`
                          : undefined
                      }
                      metaText="Native amount stays in account currency; snapshot locks at save without mutating history."
                      onPressManualRate={() => setManualFxSheetOpen(true)}
                    />
                    <AppInput
                      testID="tx-fx-rate-input"
                      label={`Optional Transaction FX Rate (1 ${activeAccount.currencyCode} = ? ${regional.reportingCurrencyCode})`}
                      value={fxRateText}
                      onChangeText={(txt) => {
                        setDirty(true);
                        setFxRateText(txt);
                      }}
                      placeholder="Leave blank to use stored rate for tx date"
                      keyboardType="decimal-pad"
                      error={foreignEntryPreview.overrideError ?? undefined}
                    />
                  </View>
                ) : null}
              </View>
            </ListCard>

            <TransactionAttachmentsCard
              testID="tx-form-attachments"
              items={attachments}
              errorMessage={attachmentError}
              disabled={form.submitting}
              onCaptureCamera={() => handleAttachSource('CAMERA')}
              onPickGallery={() => handleAttachSource('GALLERY')}
              onPickDocument={() => handleAttachSource('DOCUMENT')}
              onPressItem={(item) => {
                if (item.integrityStatus !== 'PENDING' && params?.transactionId) {
                  setPreviewAttachment({
                    id: item.id,
                    transactionId: params.transactionId,
                    fileName: item.fileName,
                    mimeType: item.mimeType,
                    fileSizeBytes: item.fileSizeBytes,
                    sha256Hex: 'verified',
                    integrityStatus: item.integrityStatus,
                    localUri: item.localUri,
                  });
                }
              }}
              onRemoveItem={(item) => {
                if (item.pendingAsset) {
                  setAttachments((prev) => prev.filter((x) => x.id !== item.id));
                  return;
                }
                void getAppContainer()
                  .ledger.attachmentUseCases.removeAttachment(item.id, true)
                  .then(() => setAttachments((prev) => prev.filter((x) => x.id !== item.id)))
                  .catch((err) =>
                    setAttachmentError(err instanceof Error ? err.message : 'Unable to remove.')
                  );
              }}
            />

            <AppButton
              testID="tx-save-button"
              title={ctaTitle}
              onPress={() => {
                handleSavePress().catch(() => undefined);
              }}
              loading={form.submitting}
              disabled={
                form.submitting ||
                Boolean(isCrossCurrencyTransfer && crossCurrencyPreview?.isBlocked)
              }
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

      <ManualFxRateSheet
        testID="tx-manual-fx-sheet"
        visible={manualFxSheetOpen}
        initialBaseCurrency={activeAccount?.currencyCode ?? 'USD'}
        initialQuoteCurrency={
          isCrossCurrencyTransfer && destinationAccount
            ? destinationAccount.currencyCode
            : regional.reportingCurrencyCode
        }
        initialEffectiveDate={form.values.txDate}
        onSaved={() => {
          setManualFxSheetOpen(false);
          getAppContainer()
            .ledger.fxUseCases.listRates()
            .then((next) => setFxRates(next))
            .catch(() => undefined);
        }}
        onClose={() => setManualFxSheetOpen(false)}
      />

      <AttachmentFullscreenModal
        visible={previewAttachment !== null}
        item={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        onDeleteAttachment={async (attachmentId) => {
          await getAppContainer().ledger.attachmentUseCases.removeAttachment(attachmentId, true);
          setAttachments((prev) => prev.filter((x) => x.id !== attachmentId));
        }}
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
  fxSectionGap: { gap: 10 },
});
