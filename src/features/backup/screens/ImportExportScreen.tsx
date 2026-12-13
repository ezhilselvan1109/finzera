import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso } from '@core/domain/LocalDate';
import { formatMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { MASKED_AMOUNT_PLACEHOLDER, usePrivacyMask } from '@core/session/usePrivacyMask';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type {
  ImportColumnMapping,
  ImportDryRunSummary,
  ImportTargetField,
  ParsedImportTable,
} from '@features/backup/domain/SpreadsheetImportParser';
import { pickLocalFileWithBytes } from '@features/backup/infra/BackupFilePickerAdapter';
import type { DataExportFormat } from '@features/backup/use-cases/FilteredExportUseCase';
import type { ImportHistoryRecord } from '@features/backup/use-cases/GuidedImportUseCase';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppSwitch,
  ConfirmationModal,
  FilterChipGroup,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  SelectDropdown,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ImportExport'>;

const EXPORT_FORMAT_OPTIONS: Array<{ value: DataExportFormat; label: string }> = [
  { value: 'CSV', label: 'CSV' },
  { value: 'XLSX', label: 'Excel (.xlsx)' },
  { value: 'JSON', label: 'JSON' },
  { value: 'PDF', label: 'PDF' },
];

const MAPPING_FIELDS: ReadonlyArray<{ readonly key: ImportTargetField; readonly label: string }> = [
  { key: 'txDate', label: 'Date Column *' },
  { key: 'amount', label: 'Amount Column *' },
  { key: 'txType', label: 'Type Column (Income/Expense)' },
  { key: 'title', label: 'Title / Description' },
  { key: 'categoryName', label: 'Category Column' },
  { key: 'currencyCode', label: 'Currency Column' },
  { key: 'accountName', label: 'Account Column' },
  { key: 'notes', label: 'Notes Column' },
];

export function ImportExportScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const { isMasked: hideBalances } = usePrivacyMask();

  const [tab, setTab] = useState<'EXPORT' | 'IMPORT'>(route.params?.initialTab ?? 'EXPORT');
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [exportFormat, setExportFormat] = useState<DataExportFormat>('CSV');
  const [includeAttachmentsZip, setIncludeAttachmentsZip] = useState(false);
  const [unmaskedConfirmOpen, setUnmaskedConfirmOpen] = useState(false);

  const [parsedTable, setParsedTable] = useState<ParsedImportTable | null>(null);
  const [columnMapping, setColumnMapping] = useState<ImportColumnMapping>({});
  const [targetAccountId, setTargetAccountId] = useState<string>('');
  const [dryRun, setDryRun] = useState<ImportDryRunSummary | null>(null);
  const [importHistory, setImportHistory] = useState<ImportHistoryRecord[]>([]);

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{
    kind: 'success' | 'error' | 'warning' | 'info';
    title: string;
    description?: string;
  } | null>(null);

  const loadContext = useCallback(async () => {
    try {
      const container = getAppContainer();
      const [accs, hist] = await Promise.all([
        container.ledger.accountUseCases.listAccounts({ includeArchived: false }),
        container.ledger.guidedImportUseCase.listImportHistory(),
      ]);
      setAccounts(accs);
      if (accs.length > 0 && !targetAccountId) {
        setTargetAccountId(accs[0]!.id);
      }
      setImportHistory(hist);
    } catch {
      // Non-blocking initial load
    }
  }, [targetAccountId]);

  useEffect(() => {
    void loadContext();
  }, [loadContext, focusTick]);

  const executeExport = async (allowUnmaskedWhenHidden: boolean) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await getAppContainer().ledger.filteredExportUseCase.execute({
        format: exportFormat,
        includeAttachmentsZip,
        hideBalances,
        allowUnmaskedWhenHidden,
        exportedAtUtc: nowUtcIso(),
      });
      setBanner({
        kind: 'success',
        title: `Exported ${res.rowCount} transaction(s) (${res.format})`,
        description: `${res.fileName} (${res.byteLength} B)${res.masked ? ' · Values masked per Hide Balances' : ''}${res.attachmentsCount > 0 ? ` · ${res.attachmentsCount} receipt(s) zipped` : ''}.`,
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePressExport = () => {
    if (hideBalances) {
      setUnmaskedConfirmOpen(true);
      return;
    }
    void executeExport(true);
  };

  const handlePickImportFile = async () => {
    setBanner(null);
    setDryRun(null);
    try {
      const picked = await pickLocalFileWithBytes({
        fs: getAppContainer().infra.fs,
        mimeTypes: [
          'text/csv',
          'application/json',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '*/*',
        ],
      });
      if (!picked) return;
      const parsed = getAppContainer().ledger.guidedImportUseCase.parseFileBytes(
        picked.name,
        picked.bytes
      );
      setParsedTable(parsed);
      setColumnMapping(parsed.suggestedMapping);
      setBanner({
        kind: 'info',
        title: `Parsed ${parsed.rows.length} row(s) from ${parsed.fileName}`,
        description: 'Review column mapping and run validation preview before importing.',
      });
    } catch (err) {
      setParsedTable(null);
      setBanner({
        kind: 'error',
        title: 'Unable to parse selected file',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDryRun = async () => {
    if (!parsedTable || !targetAccountId) {
      setBanner({
        kind: 'error',
        title: 'Select an import file and an active target account first.',
      });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const summary = await getAppContainer().ledger.guidedImportUseCase.runDryRunValidation({
        parsed: parsedTable,
        mapping: columnMapping,
        defaultAccountId: targetAccountId,
      });
      setDryRun(summary);
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Validation preview failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!dryRun) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await getAppContainer().ledger.guidedImportUseCase.commitImportBatch(dryRun);
      setParsedTable(null);
      setDryRun(null);
      await loadContext();
      setBanner({
        kind: 'success',
        title: `Imported ${res.importedCount} transaction(s)`,
        description: `Skipped ${res.skippedDuplicateCount} duplicate(s), ${res.failedCount} invalid row(s). Balances updated atomically.`,
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Import failed cleanly (zero partial writes)',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const headerOptions = parsedTable
    ? [
        { value: '__NONE__', label: 'Skip / Not mapped' },
        ...parsedTable.headers.map((h) => ({ value: h, label: h })),
      ]
    : [];

  return (
    <View testID="import-export-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Import & Export Data"
        subtitle="Filtered CSV, XLSX, JSON, PDF export & guided import"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        <SegmentedControl<'EXPORT' | 'IMPORT'>
          testID="import-export-tabs"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setBanner(null);
          }}
          options={[
            { value: 'EXPORT', label: 'Export Ledger' },
            { value: 'IMPORT', label: 'Guided Import' },
          ]}
        />

        {banner ? (
          <StateBanner kind={banner.kind} title={banner.title} description={banner.description} />
        ) : null}

        {tab === 'EXPORT' ? (
          <>
            <SectionHeader title="Export Format & Options" />
            <ListCard>
              <View style={styles.gapMd}>
                <FilterChipGroup<DataExportFormat>
                  value={exportFormat}
                  options={EXPORT_FORMAT_OPTIONS}
                  onChange={setExportFormat}
                  testID="export-format-chips"
                />
                <AppSwitch
                  testID="export-include-attachments-switch"
                  label="Include Receipt Attachments (.zip)"
                  description="Packages SHA-256 verified attachment files alongside your export"
                  value={includeAttachmentsZip}
                  onValueChange={setIncludeAttachmentsZip}
                />
                <AppButton
                  testID="export-run-btn"
                  title={busy ? 'Preparing Export...' : `Export & Share ${exportFormat}`}
                  disabled={busy}
                  onPress={handlePressExport}
                />
              </View>
            </ListCard>
          </>
        ) : (
          <>
            <SectionHeader title="1. Choose Spreadsheet (CSV / XLSX / JSON)" />
            <ListCard>
              <View style={styles.gapMd}>
                <SelectDropdown<string>
                  testID="import-target-account-select"
                  label="Default Target Account *"
                  value={targetAccountId}
                  options={accounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.currencyCode} · ${
                      hideBalances
                        ? MASKED_AMOUNT_PLACEHOLDER
                        : formatMinorUnits(a.currentBalanceMinor, a.currencyCode)
                    })`,
                  }))}
                  onSelect={(val) => {
                    setTargetAccountId(val);
                    setDryRun(null);
                  }}
                />
                <AppButton
                  testID="import-choose-file-btn"
                  title="Select CSV, XLSX, or JSON File"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => {
                    void handlePickImportFile();
                  }}
                />
              </View>
            </ListCard>

            {parsedTable ? (
              <>
                <SectionHeader title={`2. Map Columns (${parsedTable.fileName})`} />
                <ListCard>
                  <View style={styles.gapMd}>
                    {MAPPING_FIELDS.map((field) => (
                      <SelectDropdown<string>
                        key={field.key}
                        label={field.label}
                        value={columnMapping[field.key] ?? '__NONE__'}
                        options={headerOptions}
                        onSelect={(val) => {
                          setColumnMapping((prev) => ({
                            ...prev,
                            [field.key]: val === '__NONE__' ? null : val,
                          }));
                          setDryRun(null);
                        }}
                      />
                    ))}
                    <AppButton
                      testID="import-preview-validation-btn"
                      title={busy ? 'Validating Rows...' : 'Preview & Detect Duplicates'}
                      disabled={busy}
                      onPress={() => {
                        void handleDryRun();
                      }}
                    />
                  </View>
                </ListCard>
              </>
            ) : null}

            {dryRun ? (
              <>
                <SectionHeader title="3. Dry-Run Validation Summary" />
                <ListCard>
                  <View style={styles.gapSm}>
                    <KeyValueRow label="Total Rows" value={String(dryRun.totalRows)} />
                    <KeyValueRow label="Ready to Import" value={String(dryRun.validCandidates.length)} />
                    <KeyValueRow label="Duplicates Skipped" value={String(dryRun.duplicateRows.length)} />
                    <KeyValueRow label="Invalid Rows" value={String(dryRun.errorRows.length)} />
                  </View>

                  {dryRun.errorRows.slice(0, 5).map((issue) => (
                    <Text
                      key={`err-${issue.rowNumber}`}
                      style={{ color: tokens.colors.error, fontSize: tokens.typography.captionSm.fontSize, marginTop: 6 }}
                    >
                      Row {issue.rowNumber}: {issue.reason}
                    </Text>
                  ))}

                  <View style={{ marginTop: 12 }}>
                    <AppButton
                      testID="import-commit-btn"
                      title={
                        busy
                          ? 'Committing Batch...'
                          : `Import ${dryRun.validCandidates.length} Valid Transaction(s)`
                      }
                      disabled={busy || dryRun.validCandidates.length === 0}
                      onPress={() => {
                        void handleCommitImport();
                      }}
                    />
                  </View>
                </ListCard>
              </>
            ) : null}

            <SectionHeader title={`Import History (${importHistory.length})`} />
            {importHistory.slice(0, 5).map((h) => (
              <ListCard key={h.id}>
                <View style={styles.historyHeader}>
                  <StatusPill label={h.sourceFormat} tone="info" />
                  <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
                    {h.importedAtUtc.slice(0, 16).replace('T', ' ')}
                  </Text>
                </View>
                <Text style={{ color: tokens.colors.textPrimary, fontWeight: '600', marginTop: 6 }}>
                  {h.fileName}
                </Text>
                <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.captionSm.fontSize }}>
                  Imported: {h.importedCount} · Duplicates skipped: {h.skippedDuplicateCount} · Failed: {h.failedCount}
                </Text>
              </ListCard>
            ))}
          </>
        )}
      </PageSurface>

      <ConfirmationModal
        visible={unmaskedConfirmOpen}
        tone="warning"
        title="Hide Balances Is Active"
        description="Would you like to export masked amounts (••••••) for privacy, or export unmasked monetary figures?"
        confirmLabel="Export Masked (Safe)"
        cancelLabel="Export Unmasked"
        onCancel={() => {
          setUnmaskedConfirmOpen(false);
          void executeExport(true);
        }}
        onConfirm={() => {
          setUnmaskedConfirmOpen(false);
          void executeExport(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gapMd: { gap: 12 },
  gapSm: { gap: 6 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
