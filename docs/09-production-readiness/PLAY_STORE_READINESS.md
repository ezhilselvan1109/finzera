# Google Play Store Readiness & Release Checklist

> **Package:** `com.finzera.app`  
> **App Name:** Finzera (`0.1.0`, `versionCode 1`)  
> **Build Artifacts Verified:** `app-release.apk` (`51,746,736` B, `arm64-v8a`) · `app-release.aab` (`36,563,474` B, `arm64-v8a`)  
> **Updated:** 2026-12-13

---

## 1. Technical & Manifest Verification

| Check | Observed Value | Status | Action Needed |
|---|---|---|---|
| Application ID | `com.finzera.app` | PASS | None |
| Version Code / Name | `versionCode 1` / `versionName "0.1.0"` | PASS | Increment `versionCode` per Play upload |
| `minSdkVersion` / `targetSdkVersion` | `24` (Android 7.0) / `36` (Android 16) | PASS | Meets Play target-API policy |
| Hermes & New Architecture | `hermesEnabled=true`, `newArchEnabled=true` | PASS | Verified on hardware (`OPPO CPH2269`) |
| `android:allowBackup` | `"false"` (+ explicit SecureStore exclusion XML) | PASS | Prevents unencrypted ADB/cloud extract |
| `FLAG_SECURE` Native Module | `FlagSecureModule` / `FlagSecurePackage` | PASS | Dynamic screen-capture protection |
| AAB Output Build | `bundleRelease` succeeded (`36,563,474` B) | PASS | Build universal/multi-ABI AAB for Play (`-PreactNativeArchitectures=armeabi-v7a,arm64-v8a`) |
| Production Keystore Signing | `buildTypes.release` currently uses `signingConfigs.debug` | **BLOCKER** | Supply offline Play upload keystore (see [OAUTH_AND_SIGNING_SETUP.md](./OAUTH_AND_SIGNING_SETUP.md)) |
| R8 / ProGuard & Resource Shrinking | `minifyEnabled false` (default) | ADVISORY | Consider testing `android.enableMinifyInReleaseBuilds=true` + R8 keep rules for SQLCipher/Play Services |

---

## 2. Merged Release Manifest Permissions Audit

Inspected from `android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml`:

| Permission | Reason / Source | Action / Play Disclosure |
|---|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | Optional FX refresh & Google Drive `appDataFolder` | Disclose optional sync & FX |
| `USE_BIOMETRIC`, `USE_FINGERPRINT` | Biometric App Lock (`expo-local-authentication`) | Standard biometric unlock |
| `CAMERA` | Receipt capture (`expo-image-picker`), microphone blocked (`RECORD_AUDIO` removed) | Disclose photo/receipt attachment |
| `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="32"`) | Scoped pre-API 33 storage compatibility | Handled automatically |
| `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `VIBRATE`, `WAKE_LOCK`, `FOREGROUND_SERVICE` | Local scheduled reminders & WorkManager background tasks | Notification permission prompt |
| `SYSTEM_ALERT_WINDOW` | Inherited from Expo React Native base manifest | **RECOMMEND CLEANUP:** Add `"android.permission.SYSTEM_ALERT_WINDOW"` to `expo.android.blockedPermissions` in `app.json` and re-prebuild before Play submission |
| `com.google.android.c2dm.permission.RECEIVE`, `BIND_GET_INSTALL_REFERRER_SERVICE` | Transitive Play Services libraries | Verify unused ones or block cleanly if unneeded |

---

## 3. Google Play Console Disclosures Required

1. **Data Safety Form:**
   - All core financial records (accounts, transactions, budgets, debts, categories, receipts) remain strictly on-device inside SQLCipher AES-256 encrypted storage.
   - External transmissions occur **only** on explicit user action:
     - Optional FX rate refresh (`api.frankfurter.dev/v2` and `@fawazahmed0/currency-api` CDN) sends **only** currency codes and dates (zero PII/amounts/account IDs).
     - Optional Google Drive backup sends **only** client-side AES-256-GCM encrypted `.fzbak` archives (`PBKDF2-600k`) into the user's hidden `drive.appdata` folder.
   - No analytics SDKs, ad SDKs, crash telemetry uploaders, or Firebase Cloud Messaging tokens exist.
2. **Financial Features / Privacy Policy URL:**
   - Publish a privacy policy explaining offline-first encrypted storage, zero server backend, and optional user-controlled Drive backups before submitting to Play Console.
3. **Store Listing Assets:**
   - App icon (`512x512`), feature graphic (`1024x500`), release phone screenshots, and Data Safety answers must be uploaded directly in Play Console.
