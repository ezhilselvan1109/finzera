import { useCallback } from 'react';
import { useSessionStore } from './SessionStore';

export const MASKED_AMOUNT_PLACEHOLDER = '••••••';

/**
 * Resolves the effective "Hide Balances" state for the current UI session.
 * Persisted setting (`preferences.security.hideBalances`) can be overridden
 * temporarily in memory (`hideBalancesSessionOverride`), which automatically
 * clears whenever the app locks or restarts.
 */
export function usePrivacyMask() {
  const isPersistedHideBalances = useSessionStore(
    (s) => s.preferences.security.hideBalances
  );
  const sessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setSessionOverride = useSessionStore((s) => s.setHideBalancesSessionOverride);

  const isMasked = sessionOverride ?? isPersistedHideBalances;

  const toggleMask = useCallback(() => {
    setSessionOverride(!isMasked);
  }, [isMasked, setSessionOverride]);

  return {
    isMasked,
    isPersistedHideBalances,
    sessionOverride,
    setSessionOverride,
    toggleMask,
  } as const;
}
