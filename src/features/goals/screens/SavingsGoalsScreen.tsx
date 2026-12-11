import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  EmptyState,
  GradientHeader,
  GradientSurface,
  ListCard,
  PageSurface,
  ProgressBar,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { CreateGoalSheet } from '../components/CreateGoalSheet';
import { GoalDetailsSheet } from '../components/GoalDetailsSheet';
import type {
  GoalContributionRecord,
  GoalsOverviewSummary,
  SavingsGoalRecord,
} from '../domain/GoalPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'SavingsGoals'>;
type GoalFilterTab = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

const FILTER_TABS: readonly { value: GoalFilterTab; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export function SavingsGoalsScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [tab, setTab] = useState<GoalFilterTab>('ACTIVE');
  const [goals, setGoals] = useState<readonly SavingsGoalRecord[]>([]);
  const [summary, setSummary] = useState<GoalsOverviewSummary | null>(null);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoalRecord | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<SavingsGoalRecord | null>(null);
  const [selectedContributions, setSelectedContributions] = useState<
    readonly GoalContributionRecord[]
  >([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const { goalUseCases, accountUseCases } = getAppContainer().ledger;
      const [overview, accList] = await Promise.all([
        goalUseCases.listGoalsOverview({ includeArchived: true }),
        accountUseCases.listAccounts({ includeArchived: false }),
      ]);
      setGoals(overview.goals);
      setSummary(overview.summary);
      setAccounts(accList);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load savings goals.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, focusTick]);

  const fmt = useCallback(
    (minor: number, currencyCode: string) =>
      MoneyFormatter.format(minor, {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        masked: isMasked,
      }),
    [
      isMasked,
      regional.currencySymbolPlacement,
      regional.decimalSeparator,
      regional.numberGrouping,
    ]
  );

  const openGoalDetails = async (goal: SavingsGoalRecord) => {
    try {
      const snap = await getAppContainer().ledger.goalUseCases.getGoalDetails(goal.id);
      setSelectedGoal(snap.goal);
      setSelectedContributions(snap.contributions);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open goal details.');
    }
  };

  const filtered = goals.filter((g) => g.status === tab);

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="savings-goals-header"
        title="Savings Goals"
        subtitle={
          summary
            ? `${summary.activeCount} active · ${summary.completedCount} reached`
            : 'Earmarked non-expense targets'
        }
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface contentContainerStyle={styles.scrollContent}>
        <GradientSurface
          preset="header"
          style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}
        >
          <Text style={{ color: tokens.colors.headerSubtext, fontSize: 13, fontWeight: '600' }}>
            Total Saved Across Goals ({regional.reportingCurrencyCode})
          </Text>
          <Text
            style={{
              color: tokens.colors.headerText,
              fontSize: tokens.typography.displayHero.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {summary && !summary.fxUnavailable && summary.totalSavedMinor !== null
              ? fmt(summary.totalSavedMinor, summary.reportingCurrencyCode)
              : summary?.fxUnavailable
                ? 'FX Unavailable'
                : fmt(0, regional.reportingCurrencyCode)}
          </Text>
          {summary && summary.nativeByCurrency.length > 0 ? (
            <Text style={{ color: tokens.colors.headerSubtext, fontSize: 12 }}>
              {summary.nativeByCurrency
                .map((n) => `${fmt(n.savedMinor, n.currencyCode)} / ${fmt(n.targetMinor, n.currencyCode)}`)
                .join('  ·  ')}
            </Text>
          ) : null}
        </GradientSurface>

        <SegmentedControl
          testID="savings-goals-tabs"
          options={FILTER_TABS}
          value={tab}
          onChange={setTab}
        />

        {errorMessage ? (
          <StateBanner kind="error" title="Goals error" description={errorMessage} />
        ) : null}

        <AppButton
          testID="savings-goals-add-btn"
          title="New Savings Goal"
          onPress={() => {
            setEditingGoal(null);
            setCreateOpen(true);
          }}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="target"
            title={
              tab === 'ACTIVE'
                ? 'No active savings goals'
                : tab === 'COMPLETED'
                  ? 'No completed goals yet'
                  : 'No archived goals'
            }
            description="Create dedicated savings targets without inflating your monthly Expense KPIs."
          />
        ) : (
          <View style={styles.listCol}>
            {filtered.map((g) => (
              <Pressable
                key={g.id}
                testID={`savings-goal-card-${g.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${g.name}, ${g.progressPct}% funded`}
                onPress={() => {
                  void openGoalDetails(g);
                }}
              >
                <ListCard>
                  <View style={styles.cardBody}>
                    <View style={styles.cardHeader}>
                      <View style={styles.titleRow}>
                        <View style={[styles.dot, { backgroundColor: g.colorHex }]} />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: tokens.colors.textPrimary,
                            fontSize: 16,
                            fontWeight: '700',
                            flex: 1,
                          }}
                        >
                          {g.name}
                        </Text>
                      </View>
                      <StatusPill
                        label={g.status === 'COMPLETED' ? 'Reached' : g.currencyCode}
                        tone={g.status === 'COMPLETED' ? 'success' : 'info'}
                      />
                    </View>

                    <ProgressBar
                      progressPercent={g.progressPct}
                      label={`${fmt(g.savedMinor, g.currencyCode)} of ${fmt(g.targetMinor, g.currencyCode)}`}
                      tone={g.status === 'COMPLETED' ? 'success' : 'primary'}
                    />

                    <View style={styles.metaRow}>
                      <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>
                        Remaining: {fmt(g.remainingMinor, g.currencyCode)}
                      </Text>
                      {g.targetDate ? (
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                          Target: {LocalDateFormatter.formatDate(g.targetDate, regional.dateFormat)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </ListCard>
              </Pressable>
            ))}
          </View>
        )}
      </PageSurface>

      <CreateGoalSheet
        visible={createOpen}
        accounts={accounts}
        editGoal={editingGoal}
        onSaved={() => {
          void loadData();
        }}
        onClose={() => {
          setCreateOpen(false);
          setEditingGoal(null);
        }}
      />

      <GoalDetailsSheet
        visible={selectedGoal !== null}
        goal={selectedGoal}
        contributions={selectedContributions}
        accounts={accounts}
        onUpdated={(nextGoal, nextContribs) => {
          setSelectedGoal(nextGoal);
          setSelectedContributions(nextContribs);
          void loadData();
        }}
        onEditGoal={(goal) => {
          setSelectedGoal(null);
          setEditingGoal(goal);
          setCreateOpen(true);
        }}
        onDeleted={() => {
          setSelectedGoal(null);
          void loadData();
        }}
        onClose={() => setSelectedGoal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { gap: 12, paddingBottom: 32 },
  heroCard: { padding: 18, gap: 6 },
  listCol: { gap: 10 },
  cardBody: { gap: 10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
