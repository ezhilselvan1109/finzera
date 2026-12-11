import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  AppSwitch,
  BottomSheetModal,
  ConfirmationModal,
  FilterChipGroup,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { ReportExportFormat } from '../infra/ReportExportAdapter';

export interface ExportOptionsSheetProps {
  readonly visible: boolean;
  readonly hideBalances: boolean;
  readonly exporting: boolean;
  readonly onClose: () => void;
  readonly onConfirmExport: (opts: {
    readonly format: ReportExportFormat;
    readonly allowUnmaskedWhenHidden: boolean;
  }) => void;
}

const FORMAT_OPTIONS: Array<{ value: ReportExportFormat; label: string }> = [
  { value: 'PDF', label: 'PDF Report' },
  { value: 'XLSX', label: 'Excel (.xlsx)' },
  { value: 'CSV', label: 'CSV' },
];

export function ExportOptionsSheet({
  visible,
  hideBalances,
  exporting,
  onClose,
  onConfirmExport,
}: ExportOptionsSheetProps) {
  const { tokens } = useAppTheme();
  const [format, setFormat] = useState<ReportExportFormat>('PDF');
  const [allowUnmaskedWhenHidden, setAllowUnmaskedWhenHidden] = useState(false);
  const [confirmUnmaskedVisible, setConfirmUnmaskedVisible] = useState(false);

  useEffect(() => {
    if (visible) {
      // OD-P7-04: reset to privacy-first masked default whenever sheet opens
      setAllowUnmaskedWhenHidden(false);
      setConfirmUnmaskedVisible(false);
    }
  }, [visible]);

  const handleToggleUnmasked = (next: boolean) => {
    if (!next) {
      setAllowUnmaskedWhenHidden(false);
      return;
    }
    setConfirmUnmaskedVisible(true);
  };

  return (
    <>
      <BottomSheetModal
        visible={visible}
        title="Export Financial Report"
        subtitle="Select an offline file format to generate & share"
        onClose={onClose}
        testID="export-options-sheet"
      >
        <View style={styles.content}>
          <Text style={[tokens.typography.labelMd, { color: tokens.colors.textPrimary }]}>
            Export Format
          </Text>
          <FilterChipGroup
            options={FORMAT_OPTIONS}
            value={format}
            onChange={(next) => setFormat(next)}
            testID="export-format-chips"
          />

          {hideBalances ? (
            <View style={styles.privacySection}>
              <StateBanner
                kind="info"
                title="Hide Balances Privacy Active"
                description={
                  allowUnmaskedWhenHidden
                    ? 'You explicitly confirmed exporting actual monetary figures for this file.'
                    : 'Monetary amounts will be masked (••••••) by default under Privacy Policy OD-P7-04.'
                }
              />
              <AppSwitch
                label="Include Actual Monetary Values"
                description="Requires confirmation while Hide Balances is enabled"
                value={allowUnmaskedWhenHidden}
                onValueChange={handleToggleUnmasked}
                testID="export-unmasked-switch"
              />
            </View>
          ) : (
            <Text style={[tokens.typography.captionSm, { color: tokens.colors.textSecondary }]}>
              Report exports are generated locally on-device with formula-injection protection.
            </Text>
          )}

          <View style={styles.actions}>
            <AppButton
              title={exporting ? 'Generating...' : `Export ${format}`}
              variant="primary"
              loading={exporting}
              disabled={exporting}
              onPress={() => onConfirmExport({ format, allowUnmaskedWhenHidden })}
              fullWidth
              testID="confirm-export-btn"
            />
            <AppButton title="Cancel" variant="ghost" onPress={onClose} fullWidth />
          </View>
        </View>
      </BottomSheetModal>

      <ConfirmationModal
        visible={confirmUnmaskedVisible}
        tone="warning"
        title="Export Unmasked Financial Values?"
        description="Hide Balances is currently ON. Confirming will write real monetary amounts into the exported file."
        confirmLabel="Export Actual Values"
        cancelLabel="Keep Masked"
        onConfirm={() => {
          setAllowUnmaskedWhenHidden(true);
          setConfirmUnmaskedVisible(false);
        }}
        onCancel={() => {
          setAllowUnmaskedWhenHidden(false);
          setConfirmUnmaskedVisible(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 14,
  },
  privacySection: {
    gap: 10,
  },
  actions: {
    gap: 8,
    marginTop: 4,
  },
});
