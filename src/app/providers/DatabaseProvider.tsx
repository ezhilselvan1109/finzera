import React, { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { Logger } from '@core/logging/Logger';
import { useSessionStore } from '@core/session/SessionStore';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { LoadingScreen } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  getAppContainer,
  initializeAppContainer,
  type ContainerBootstrapOverrides,
} from '../container';

export interface DatabaseProviderProps {
  children: React.ReactNode;
  bootstrapOverrides?: ContainerBootstrapOverrides;
}

export function DatabaseProvider({ children, bootstrapOverrides }: DatabaseProviderProps) {
  const { applyAppearancePreferences } = useAppTheme();
  const dbStatus = useSessionStore((s) => s.dbStatus);
  const lastError = useSessionStore((s) => s.lastError);
  const setDatabaseInitializing = useSessionStore((s) => s.setDatabaseInitializing);
  const setDatabaseReady = useSessionStore((s) => s.setDatabaseReady);
  const setDatabaseError = useSessionStore((s) => s.setDatabaseError);
  const setOnboardingCompleted = useSessionStore((s) => s.setOnboardingCompleted);
  const setPreferences = useSessionStore((s) => s.setPreferences);
  const setPinConfigured = useSessionStore((s) => s.setPinConfigured);
  const setLocked = useSessionStore((s) => s.setLocked);
  const setLastBackgroundAtMs = useSessionStore((s) => s.setLastBackgroundAtMs);
  const [attempt, setAttempt] = useState(0);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setDatabaseInitializing();
      try {
        const container = await initializeAppContainer(bootstrapOverrides);
        const [prefs, pinEnabled, onboardingDone] = await Promise.all([
          container.securityUseCases.loadPreferences(),
          container.securityUseCases.isAppLockEnabled(),
          container.settingsRepo.isOnboardingCompleted(),
        ]);

        if (cancelled) return;

        applyAppearancePreferences({
          themeMode: prefs.appearance.themeMode,
          accentPreset: prefs.appearance.accentPreset,
          density: prefs.appearance.layoutDensity,
          fontScale: prefs.appearance.fontScale,
        });
        setPreferences(prefs);
        setOnboardingCompleted(onboardingDone);
        setPinConfigured(pinEnabled);
        await syncFlagSecurePreference(prefs.security.flagSecureEnabled);

        if (pinEnabled) {
          setLocked(true);
        }

        setDatabaseReady(container.schemaVersion, container.sqlCipherVersion);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        Logger.error('DatabaseProvider', 'Encrypted vault initialization failed', err);
        if (!cancelled) {
          setDatabaseError(msg);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    attempt,
    bootstrapOverrides,
    applyAppearancePreferences,
    setDatabaseError,
    setDatabaseInitializing,
    setDatabaseReady,
    setLocked,
    setOnboardingCompleted,
    setPinConfigured,
    setPreferences,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (useSessionStore.getState().dbStatus !== 'READY') return;

      if (nextState === 'background' || nextState === 'inactive') {
        setLastBackgroundAtMs(Date.now());
      } else if (nextState === 'active' && prev !== 'active') {
        getAppContainer()
          .securityUseCases.handleForegroundResume()
          .catch((err) => Logger.error('DatabaseProvider', 'Foreground relock check failed', err));
      }
    });
    return () => subscription.remove();
  }, [setLastBackgroundAtMs]);

  if (dbStatus === 'UNINITIALIZED' || dbStatus === 'INITIALIZING') {
    return <LoadingScreen message="Opening encrypted Finzera vault..." />;
  }

  if (dbStatus === 'ERROR') {
    return (
      <RecoveryDiagnosticsScreen
        errorMessage={lastError ?? 'Encrypted storage initialization failed.'}
        onRetryInitialization={() => setAttempt((n) => n + 1)}
      />
    );
  }

  return <>{children}</>;
}
