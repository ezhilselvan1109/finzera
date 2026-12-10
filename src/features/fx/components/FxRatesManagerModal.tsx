import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getAppContainer } from '@app/container';
import { nowUtcIso, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import {
  DEFAULT_FX_REFRESH_METADATA,
  type FxRefreshMetadata,
} from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  AppButton,
  BottomSheetModal,
  EmptyState,
  FxRateDetailSheet,
  KeyValueRow,
  StateBanner,
  StatusPill,
  type FxRateDetailItem,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  evaluateFxRateFreshness,
  formatRationalRateDecimal,
  type FxRateEntry,
} from '../domain/FxConversionPolicy';
import { ManualFxRateSheet } from './ManualFxRateSheet';

export interface FxRatesManagerModalProps {
  readonly visible: boolean;
  readonly reportingCurrencyCode: string;
  readonly accountCurrencies: readonly string[];
  readonly onRatesChanged: () => void;
  readonly onClose: () => void;
}

export function FxRatesManagerModal({
  visible,
  reportingCurrencyCode,
  accountCurrencies,
  onRatesChanged,
  onClose,
}: FxRatesManagerModalProps) {
  const { tokens } = useAppTheme();
  const [rates, setRates] = useState<FxRateEntry[]>([]);
  const [refreshMeta, setRefreshMeta] = useState<FxRefreshMetadata>(DEFAULT_FX_REFRESH_METADATA);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPreset, setManualPreset] = useState<{
    base: string;
    quote: string;
    rateText: string;
  }>({ base: 'USD', quote: reportingCurrencyCode, rateText: '' });
  const [selectedDetail, setSelectedDetail] = useState<FxRateDetailItem | null>(null);

  const loadData = useCallback(async () => {
    try {
      const { fxUseCases } = getAppContainer().ledger;
      const [allRates, meta] = await Promise.all([
        fxUseCases.listRates(),
        fxUseCases.getRefreshMetadata(),
      ]);
      setRates(allRates);
      setRefreshMeta(meta);
    } catch {
      setStatusMessage({ kind: 'error', text: 'Unable to load local FX rates.' });
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setStatusMessage(null);
      loadData().catch(() => undefined);
    }
  }, [visible, loadData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setStatusMessage(null);
    try {
      const { fxUseCases, accountUseCases } = getAppContainer().ledger;
      const allAccs = await accountUseCases.listAccounts({ includeArchived: false });
      const quotes = Array.from(
        new Set([...accountCurrencies, ...allAccs.map((a) => a.currencyCode)])
      ).filter((c) => c !== reportingCurrencyCode);

      if (quotes.length === 0) {
        quotes.push(reportingCurrencyCode === 'USD' ? 'EUR' : 'USD');
      }

      const res = await fxUseCases.refreshRates({
        baseCurrencyCode: reportingCurrencyCode,
        quoteCurrencyCodes: quotes,
      });
      setRefreshMeta(res.metadata);
      await loadData();
      useSessionStore.getState().bumpFocusTick();
      onRatesChanged();

      if (res.outcome === 'REFRESHED') {
        setStatusMessage({ kind: 'info', text: res.message });
      } else if (res.outcome === 'DEBOUNCED') {
        setStatusMessage({ kind: 'info', text: res.message });
      } else if (res.outcome === 'OFFLINE') {
        setStatusMessage({ kind: 'warning', text: res.message });
      } else {
        setStatusMessage({ kind: 'error', text: res.message });
      }
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to refresh FX rates.',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const nowRef = parseUtcIsoTimestamp(nowUtcIso());

  return (
    <>
      <BottomSheetModal
        visible={visible}
        title="Exchange Rates (FX)"
        subtitle="Hybrid local store · Manual rates never expire (Contracts 1-4)"
        onClose={onClose}
        testID="fx-rates-manager-modal"
        footer={
          <View style={styles.footerRow}>
            <View style={styles.half}>
              <AppButton
                testID="fx-manager-add-manual-btn"
                title="Add Manual Rate"
                variant="secondary"
                onPress={() => {
                  setManualPreset({
                    base: reportingCurrencyCode === 'USD' ? 'EUR' : 'USD',
                    quote: reportingCurrencyCode,
                    rateText: '',
                  });
                  setManualOpen(true);
                }}
              />
            </View>
            <View style={styles.half}>
              <AppButton
                testID="fx-manager-refresh-btn"
                title={refreshing ? 'Refreshing...' : 'Refresh Rates'}
                loading={refreshing}
                disabled={refreshing}
                onPress={() => {
                  handleRefresh().catch(() => undefined);
                }}
              />
            </View>
          </View>
        }
      >
        <View style={styles.body}>
          {statusMessage ? (
            <StateBanner
              kind={statusMessage.kind}
              title={
                statusMessage.kind === 'error'
                  ? 'Refresh notice'
                  : statusMessage.kind === 'warning'
                    ? 'Offline mode'
                    : 'FX Update'
              }
              description={statusMessage.text}
            />
          ) : null}

          <View
            style={[
              styles.metaCard,
              {
                backgroundColor: tokens.colors.surfaceAlt,
                borderColor: tokens.colors.border,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <KeyValueRow
              label="Last Successful Refresh"
              value={
                refreshMeta.lastSuccessUtc
                  ? refreshMeta.lastSuccessUtc.slice(0, 16).replace('T', ' ') + ' UTC'
                  : 'Never'
              }
            />
            <KeyValueRow
              label="Last Provider"
              value={refreshMeta.providerName ?? 'Local Manual Only'}
            />
          </View>

          {rates.length === 0 ? (
            <EmptyState
              icon="globe"
              title="No saved exchange rates yet"
              description="Add a manual rate or tap Refresh Rates online when needed. All core ledger features stay 100% offline."
            />
          ) : (
            <View style={styles.list}>
              {rates.map((r) => {
                const freshness = evaluateFxRateFreshness(r, nowRef).freshness;
                const formattedRate = formatRationalRateDecimal(
                  BigInt(r.rateNumerator),
                  BigInt(r.rateDenominator),
                  6
                );
                return (
                  <Pressable
                    key={r.id}
                    testID={`fx-rate-row-${r.baseCurrencyCode}-${r.quoteCurrencyCode}-${r.rateType.toLowerCase()}`}
                    accessibilityRole="button"
                    onPress={() =>
                      setSelectedDetail({
                        baseCurrencyCode: r.baseCurrencyCode,
                        quoteCurrencyCode: r.quoteCurrencyCode,
                        rateDisplayText: formattedRate,
                        effectiveDate: r.effectiveDate,
                        retrievedAtUtc: r.retrievedAtUtc,
                        classificationLabel: r.rateType === 'MANUAL' ? 'Manual Entry' : 'Cached Provider',
                        sourceLabel: r.providerName ?? r.source,
                        freshness,
                        manualRateId: r.rateType === 'MANUAL' ? r.id : null,
                      })
                    }
                    style={[
                      styles.rateRow,
                      {
                        borderColor: tokens.colors.border,
                        backgroundColor: tokens.colors.surface,
                        borderRadius: tokens.radius.md,
                      },
                    ]}
                  >
                    <View style={styles.rateTextCol}>
                      <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
                        1 {r.baseCurrencyCode} = {formattedRate} {r.quoteCurrencyCode}
                      </Text>
                      <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                        {r.effectiveDate} · {r.providerName ?? r.source}
                      </Text>
                    </View>
                    <StatusPill
                      label={
                        freshness === 'MANUAL'
                          ? 'Manual'
                          : freshness === 'FRESH'
                            ? 'Fresh'
                            : freshness === 'STALE'
                              ? 'Stale'
                              : 'Expired'
                      }
                      tone={
                        freshness === 'MANUAL'
                          ? 'info'
                          : freshness === 'FRESH'
                            ? 'success'
                            : freshness === 'STALE'
                              ? 'warning'
                              : 'danger'
                      }
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </BottomSheetModal>

      <ManualFxRateSheet
        visible={manualOpen}
        initialBaseCurrency={manualPreset.base}
        initialQuoteCurrency={manualPreset.quote}
        initialRateText={manualPreset.rateText}
        onSaved={() => {
          loadData().catch(() => undefined);
          useSessionStore.getState().bumpFocusTick();
          onRatesChanged();
        }}
        onClose={() => setManualOpen(false)}
      />

      <FxRateDetailSheet
        visible={selectedDetail !== null}
        item={selectedDetail}
        onClose={() => setSelectedDetail(null)}
        onOverrideManual={() => {
          if (!selectedDetail) return;
          setManualPreset({
            base: selectedDetail.baseCurrencyCode,
            quote: selectedDetail.quoteCurrencyCode,
            rateText: selectedDetail.rateDisplayText,
          });
          setSelectedDetail(null);
          setManualOpen(true);
        }}
        onClearManual={(rateId) => {
          getAppContainer()
            .ledger.fxUseCases.clearManualRate(rateId)
            .then(() => {
              setSelectedDetail(null);
              loadData().catch(() => undefined);
              useSessionStore.getState().bumpFocusTick();
              onRatesChanged();
            })
            .catch(() => undefined);
        }}
        onRefreshRates={() => {
          setSelectedDetail(null);
          handleRefresh().catch(() => undefined);
        }}
        refreshing={refreshing}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  metaCard: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 6 },
  list: { gap: 8 },
  rateRow: {
    minHeight: 56,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rateTextCol: { flex: 1, gap: 2 },
  footerRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
