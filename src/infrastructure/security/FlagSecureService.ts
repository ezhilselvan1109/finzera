import { useEffect } from 'react';
import { NativeModules, Platform } from 'react-native';
import { Logger } from '@core/logging/Logger';

export interface NativeFlagSecureBridge {
  setFlagSecureEnabled(enabled: boolean): Promise<unknown>;
}

function getDefaultNativeBridge(): NativeFlagSecureBridge | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  const mod = NativeModules?.FinzeraFlagSecure as NativeFlagSecureBridge | undefined;
  if (!mod || typeof mod.setFlagSecureEnabled !== 'function') {
    return null;
  }
  return mod;
}

/**
 * Coordinates Android `WindowManager.LayoutParams.FLAG_SECURE` (`withFlagSecure.js`):
 * Active whenever the global `app_switcher_privacy` preference (`flagSecureEnabled`)
 * OR any sensitive screen override (e.g. `SCR-006` App Lock overlay) is enabled (`enabled || isLocked`).
 */
export class FlagSecureController {
  private preferenceEnabled = true;
  private readonly forcedScreenKeys = new Set<string>();
  private lastAppliedNativeState: boolean | null = null;

  constructor(
    private readonly resolveNativeBridge: () => NativeFlagSecureBridge | null = getDefaultNativeBridge
  ) {}

  get isEffectiveSecureEnabled(): boolean {
    return this.preferenceEnabled || this.forcedScreenKeys.size > 0;
  }

  get activeProtectedScreens(): readonly string[] {
    return Array.from(this.forcedScreenKeys);
  }

  async syncPreference(flagSecureEnabled: boolean): Promise<boolean> {
    this.preferenceEnabled = Boolean(flagSecureEnabled);
    return this.applyNativeState();
  }

  async setScreenProtected(screenKey: string, active: boolean): Promise<boolean> {
    if (active) {
      this.forcedScreenKeys.add(screenKey);
    } else {
      this.forcedScreenKeys.delete(screenKey);
    }
    return this.applyNativeState();
  }

  private async applyNativeState(): Promise<boolean> {
    const desired = this.isEffectiveSecureEnabled;
    if (this.lastAppliedNativeState === desired) {
      return desired;
    }
    this.lastAppliedNativeState = desired;
    const bridge = this.resolveNativeBridge();
    if (!bridge) {
      return desired;
    }
    try {
      await bridge.setFlagSecureEnabled(desired);
    } catch (err) {
      this.lastAppliedNativeState = null;
      Logger.warn('FlagSecure', 'Failed to toggle Android FLAG_SECURE cleanly.', {
        desired,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
    return desired;
  }
}

export const flagSecureController = new FlagSecureController();

export function syncFlagSecurePreference(flagSecureEnabled: boolean): Promise<boolean> {
  return flagSecureController.syncPreference(flagSecureEnabled);
}

/**
 * React hook forcing `FLAG_SECURE` while a sensitive screen (`SCR-006` App Lock) is active.
 */
export function useFlagSecureScreen(screenKey: string, active = true): void {
  useEffect(() => {
    flagSecureController.setScreenProtected(screenKey, active).catch(() => undefined);
    return () => {
      flagSecureController.setScreenProtected(screenKey, false).catch(() => undefined);
    };
  }, [screenKey, active]);
}
