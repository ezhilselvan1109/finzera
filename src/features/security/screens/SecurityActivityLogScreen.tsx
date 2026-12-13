import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { SecurityEventRecord } from '@features/security/use-cases/SecurityAndSettingsUseCases';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FilterChipGroup,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SecurityActivityLog'>;
type EventFilter = 'ALL' | 'AUTH' | 'BACKUP' | 'DATA';

const FILTER_OPTIONS: Array<{ value: EventFilter; label: string }> = [
  { value: 'ALL', label: 'All Events' },
  { value: 'AUTH', label: 'PIN & Biometrics' },
  { value: 'BACKUP', label: 'Backup & Restore' },
  { value: 'DATA', label: 'Import / Export' },
];

function classifyEvent(type: string): EventFilter {
  if (type.includes('PIN') || type.includes('BIOMETRIC') || type.includes('UNLOCK') || type.includes('LOCKOUT')) {
    return 'AUTH';
  }
  if (type.includes('BACKUP') || type.includes('RESTORE') || type.includes('DRIVE') || type.includes('WIPE')) {
    return 'BACKUP';
  }
  return 'DATA';
}

function toneForEvent(type: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (type.includes('FAILED') || type.includes('LOCKOUT') || type.includes('WIPE')) {
    return 'danger';
  }
  if (type.includes('ROLLED_BACK') || type.includes('SKIPPED')) {
    return 'warning';
  }
  if (type.includes('COMPLETED') || type.includes('CREATED') || type.includes('ENABLED') || type.includes('CONNECTED')) {
    return 'success';
  }
  return 'neutral';
}

export function SecurityActivityLogScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const [events, setEvents] = useState<SecurityEventRecord[]>([]);
  const [filter, setFilter] = useState<EventFilter>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      const list = await getAppContainer().securityUseCases.listRecentSecurityEvents(500);
      setEvents(list);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load security log.');
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents, focusTick]);

  const filtered = filter === 'ALL' ? events : events.filter((e) => classifyEvent(e.eventType) === filter);

  return (
    <View testID="security-activity-log-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Security Activity Log"
        subtitle="Audit trail (latest 500 local events · zero secrets)"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        <StateBanner
          kind="info"
          title="Zero Secret Custody Policy"
          description="Finzera logs event timestamps and categories without ever storing App PINs, passphrases, OAuth tokens, or balance numbers."
        />

        {errorMsg ? (
          <StateBanner kind="error" title="Log Load Error" description={errorMsg} />
        ) : null}

        <FilterChipGroup<EventFilter>
          value={filter}
          options={FILTER_OPTIONS}
          onChange={setFilter}
          testID="security-log-filter-chips"
        />

        <SectionHeader title={`Recorded Events (${filtered.length})`} />
        {filtered.length === 0 ? (
          <EmptyState
            icon="shield"
            title="No matching security events"
            description="Security actions such as PIN changes, backups, restores, imports, and exports appear here."
          />
        ) : (
          filtered.map((ev) => (
            <ListCard key={ev.id}>
              <View style={styles.rowHeader}>
                <StatusPill label={ev.eventType} tone={toneForEvent(ev.eventType)} />
                <Text
                  style={{
                    color: tokens.colors.textMuted,
                    fontSize: tokens.typography.captionSm.fontSize,
                  }}
                >
                  {ev.occurredAtUtc.replace('T', ' ').slice(0, 19)} UTC
                </Text>
              </View>
              {ev.detail ? (
                <Text
                  style={{
                    color: tokens.colors.textSecondary,
                    fontSize: tokens.typography.bodyMd.fontSize,
                    marginTop: 6,
                  }}
                >
                  {ev.detail}
                </Text>
              ) : null}
            </ListCard>
          ))
        )}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
});
