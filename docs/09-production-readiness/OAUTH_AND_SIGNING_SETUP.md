# Google OAuth & Android Release Signing Setup Guide

> **Application ID:** `com.finzera.app`  
> **Target Platform:** Android (`minSdkVersion 24`, `targetSdkVersion 36`)  
> **OAuth Scope:** `https://www.googleapis.com/auth/drive.appdata` (strictly app-private hidden Drive space)  
> **Updated:** 2026-12-13

---

## 1. Environment Variables (`.env`)

Finzera loads the public Android Google OAuth Client ID via `process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` inside [src/core/config/env.ts](../../src/core/config/env.ts).

1. Copy `.env.example` to `.env` (`.env` is gitignored and must **never** be committed).
2. Set:
   ```dotenv
   EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID=176651374044-1vp7bir82r2a1trldfkmeqe6ss6bvm44.apps.googleusercontent.com
   ```
3. **Zero client secret policy:** Native Android Google Play Services (`Identity.getAuthorizationClient`) authenticates via package name + signing certificate SHA-1. Never store an OAuth `client_secret`, service-account JSON, or private keystore passwords inside the repository or `.env.example`.

---

## 2. Google Cloud Console Registration (Required Before Live Drive Sync)

Live testing on `OPPO CPH2269` (`2026-12-13`) confirmed that Play Services `Identity.getAuthorizationClient` presents Google's account picker cleanly, but Google's OAuth2 backend returned:

> `This android application is not registered to use OAuth2.0, please confirm the package name and SHA-1 certificate fingerprint match what you registered in Google Developer Console.`

To enable live Google Drive `appDataFolder` backups for both local development builds and Google Play releases:

1. Open **Google Cloud Console -> APIs & Services -> Credentials** for project `176651374044`.
2. Ensure **Google Drive API** is enabled under **Enabled APIs & Services**.
3. Open OAuth Client ID `176651374044-1vp7bir82r2a1trldfkmeqe6ss6bvm44.apps.googleusercontent.com` (type **Android**) — or create separate Android OAuth clients per signing key:
   - **Package name:** `com.finzera.app`
   - **Local Debug Keystore SHA-1 (`android/app/debug.keystore`, alias `androiddebugkey`):**
     - `SHA1: 5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
     - `SHA256: FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`
   - **Production Upload Key SHA-1:** Register your generated Play Upload Keystore SHA-1.
   - **Google Play App Signing Key SHA-1:** After Play Console enrollment, copy the **App signing key certificate SHA-1** from **Play Console -> Setup -> App signing** and register an Android OAuth client for `com.finzera.app` with that SHA-1 as well.
4. Under **OAuth consent screen**:
   - Configure the **`https://www.googleapis.com/auth/drive.appdata`** scope.
   - While in **Testing** publishing status, add all QA Google accounts under **Test users** (or complete Google OAuth verification before publishing to Production).

---

## 3. Production Android Keystore & Signing Setup (Never Stored in Git)

Current `android/app/build.gradle` binds `buildTypes.release` to `signingConfigs.debug`. Before submitting `.aab` to Google Play:

1. Generate an **offline upload keystore** outside the Git repository:
   ```powershell
   keytool -genkeypair -v -storetype PKCS12 -keystore "$env:USERPROFILE\finzera-upload-key.jks" -alias finzera-upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Keep the `.jks` file and passwords strictly in an encrypted password manager / CI secret store (never inside `D:\learning\finzera`).
3. Configure Gradle release signing to read keystore paths/passwords from environment variables or `~/.gradle/gradle.properties`:
   - `FINZERA_UPLOAD_STORE_FILE`
   - `FINZERA_UPLOAD_STORE_PASSWORD`
   - `FINZERA_UPLOAD_KEY_ALIAS`
   - `FINZERA_UPLOAD_KEY_PASSWORD`
4. Verify the signed AAB certificate before Play Console upload:
   ```powershell
   keytool -printcert -jarfile android\app\build\outputs\bundle\release\app-release.aab
   ```
