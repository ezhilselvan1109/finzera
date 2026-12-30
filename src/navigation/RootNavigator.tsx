import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HeroUINativeProvider } from 'heroui-native';
import { StatusBar } from 'react-native';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
import { AccountDetailsScreen } from '@features/accounts/screens/AccountDetailsScreen';
import { AccountsOverviewScreen } from '@features/accounts/screens/AccountsOverviewScreen';
import { AddEditAccountScreen } from '@features/accounts/screens/AddEditAccountScreen';
import { AddEditCategoryScreen } from '@features/categories/screens/AddEditCategoryScreen';
import { CategoriesScreen } from '@features/categories/screens/CategoriesScreen';
import { OnboardingBiometricScreen } from '@features/onboarding/screens/OnboardingBiometricScreen';
import { OnboardingPinSetupScreen } from '@features/onboarding/screens/OnboardingPinSetupScreen';
import { OnboardingProfileScreen } from '@features/onboarding/screens/OnboardingProfileScreen';
import { OnboardingWelcomeScreen } from '@features/onboarding/screens/OnboardingWelcomeScreen';
import { AppLockScreen } from '@features/security/screens/AppLockScreen';
import { SecurityActivityLogScreen } from '@features/security/screens/SecurityActivityLogScreen';
import { SecurityAndPrivacyScreen } from '@features/security/screens/SecurityAndPrivacyScreen';
import { HelpAndAboutScreen } from '@features/settings/screens/HelpAndAboutScreen';
import { RecoveryDiagnosticsRouteScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { SettingsScreen } from '@features/settings/screens/SettingsScreen';
import { DataManagementScreen } from '@features/backup/screens/DataManagementScreen';
import { BackupRestoreScreen } from '@features/backup/screens/BackupRestoreScreen';
import { RestoreScreen } from '@features/backup/screens/RestoreScreen';
import { ImportExportScreen } from '@features/backup/screens/ImportExportScreen';
import { TagsScreen } from '@features/tags/screens/TagsScreen';
import { AddEditTransactionScreen } from '@features/transactions/screens/AddEditTransactionScreen';
import { CustomDateViewScreen } from '@features/transactions/screens/CustomDateViewScreen';
import { TransactionDetailsScreen } from '@features/transactions/screens/TransactionDetailsScreen';
import { AddEditBudgetScreen } from '@features/budgets/screens/AddEditBudgetScreen';
import { BudgetDetailsScreen } from '@features/budgets/screens/BudgetDetailsScreen';
import { BudgetsOverviewScreen } from '@features/budgets/screens/BudgetsOverviewScreen';
import { AddEditScheduleScreen } from '@features/scheduled/screens/AddEditScheduleScreen';
import { ScheduledTransactionsScreen } from '@features/scheduled/screens/ScheduledTransactionsScreen';
import { ContactDetailsScreen } from '@features/contacts/screens/ContactDetailsScreen';
import { DebtDetailsScreen } from '@features/debts/screens/DebtDetailsScreen';
import { DebtsAndContactsScreen } from '@features/debts/screens/DebtsAndContactsScreen';
import { DayViewScreen } from '@features/calendar/screens/DayViewScreen';
import { SubscriptionsScreen } from '@features/subscriptions/screens/SubscriptionsScreen';
import { NotificationsScreen } from '@features/notifications/screens/NotificationsScreen';
import { ReceiptsVaultScreen } from '@features/attachments/screens/ReceiptsVaultScreen';
import { SavingsGoalsScreen } from '@features/goals/screens/SavingsGoalsScreen';
import { NetWorthScreen } from '@features/wealth/screens/NetWorthScreen';
import { DetailedReportsScreen } from '@features/analytics/screens/DetailedReportsScreen';
import { BottomSheetPortalProvider } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { RootStackParamList } from './types';
import { WorkspaceShellScreen } from './WorkspaceShellScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { resolvedMode, tokens } = useAppTheme();
  const onboardingCompleted = useSessionStore((s) => s.onboardingCompleted);
  const isLocked = useSessionStore((s) => s.isLocked);
  const flagSecureEnabled = useSessionStore((s) => s.preferences.security.flagSecureEnabled);

  useEffect(() => {
    syncFlagSecurePreference(flagSecureEnabled).catch(() => undefined);
  }, [flagSecureEnabled]);

  useEffect(() => {
    try {
      getAppContainer()
        .securityUseCases.isAppLockEnabled()
        .then((enabled) => useSessionStore.getState().setPinConfigured(enabled))
        .catch(() => undefined);
    } catch {
      // Handled safely in unit tests that mount RootNavigator before container init.
    }
  }, []);

  return (
    <NavigationContainer>
      <StatusBar
        barStyle={resolvedMode === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={isLocked ? tokens.colors.background : tokens.colors.surface}
      />

      <HeroUINativeProvider config={{ toast: false, devInfo: { stylingPrinciples: false } }}>
        <BottomSheetPortalProvider disabled={isLocked}>
          <Stack.Navigator
            initialRouteName={onboardingCompleted ? 'WorkspaceShell' : 'OnboardingWelcome'}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: tokens.colors.background },
            }}
          >
            <Stack.Screen name="OnboardingWelcome" component={OnboardingWelcomeScreen} />
            <Stack.Screen name="OnboardingProfile" component={OnboardingProfileScreen} />
            <Stack.Screen name="OnboardingPinSetup" component={OnboardingPinSetupScreen} />
            <Stack.Screen name="OnboardingBiometric" component={OnboardingBiometricScreen} />
            <Stack.Screen name="WorkspaceShell" component={WorkspaceShellScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="SecurityAndPrivacy" component={SecurityAndPrivacyScreen} />
            <Stack.Screen name="SecurityActivityLog" component={SecurityActivityLogScreen} />
            <Stack.Screen name="RecoveryDiagnostics" component={RecoveryDiagnosticsRouteScreen} />
            <Stack.Screen name="DataManagement" component={DataManagementScreen} />
            <Stack.Screen name="BackupRestore" component={BackupRestoreScreen} />
            <Stack.Screen name="Restore" component={RestoreScreen} />
            <Stack.Screen name="ImportExport" component={ImportExportScreen} />
            <Stack.Screen name="HelpAndAbout" component={HelpAndAboutScreen} />
            <Stack.Screen name="AccountsOverview" component={AccountsOverviewScreen} />
            <Stack.Screen name="AccountDetails" component={AccountDetailsScreen} />
            <Stack.Screen name="AddEditAccount" component={AddEditAccountScreen} />
            <Stack.Screen name="Categories" component={CategoriesScreen} />
            <Stack.Screen name="AddEditCategory" component={AddEditCategoryScreen} />
            <Stack.Screen name="TagsManager" component={TagsScreen} />
            <Stack.Screen name="AddEditTransaction" component={AddEditTransactionScreen} />
            <Stack.Screen name="TransactionDetails" component={TransactionDetailsScreen} />
            <Stack.Screen name="CustomDateView" component={CustomDateViewScreen} />
            <Stack.Screen name="Budgets" component={BudgetsOverviewScreen} />
            <Stack.Screen name="BudgetDetails" component={BudgetDetailsScreen} />
            <Stack.Screen name="AddEditBudget" component={AddEditBudgetScreen} />
            <Stack.Screen name="ScheduledTransactions" component={ScheduledTransactionsScreen} />
            <Stack.Screen name="AddEditSchedule" component={AddEditScheduleScreen} />
            <Stack.Screen name="DebtsAndContacts" component={DebtsAndContactsScreen} />
            <Stack.Screen name="DebtDetails" component={DebtDetailsScreen} />
            <Stack.Screen name="ContactDetails" component={ContactDetailsScreen} />
            <Stack.Screen name="DayView" component={DayViewScreen} />
            <Stack.Screen name="Subscriptions" component={SubscriptionsScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="ReceiptsVault" component={ReceiptsVaultScreen} />
            <Stack.Screen name="SavingsGoals" component={SavingsGoalsScreen} />
            <Stack.Screen name="NetWorth" component={NetWorthScreen} />
            <Stack.Screen name="DetailedReports" component={DetailedReportsScreen} />
          </Stack.Navigator>
        </BottomSheetPortalProvider>
      </HeroUINativeProvider>

      <AppLockScreen visible={isLocked} />
    </NavigationContainer>
  );
}
