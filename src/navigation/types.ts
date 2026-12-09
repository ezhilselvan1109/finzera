export type MainTabKey = 'Home' | 'Transactions' | 'Calendar' | 'Analysis' | 'More';

export type RootStackParamList = {
  WorkspaceShell: { initialTab?: MainTabKey } | undefined;
  Settings: undefined;
  SecurityAndPrivacy: undefined;
  RecoveryDiagnostics: { errorMessage?: string | null } | undefined;
};
