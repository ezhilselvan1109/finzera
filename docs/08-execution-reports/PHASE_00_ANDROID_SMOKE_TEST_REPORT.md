# Finzera — `PHASE-00` Android Mobile Smoke Test Report

> **Document ID:** `DOC-EXEC-001`  
> **Test Date:** 2026-12-09  
> **Branch / Commit:** `dev` @ `2e0bd52` (`feat: initialize Android-only Expo SDK 55 project scaffold, core domain primitives, and CNG native plugins`)  
> **Scope:** `PHASE-00` Android Mobile Smoke Test Only (zero `PHASE-01`+ implementation started)  
> **Reference Foundation (`D:\learning\RUVILO`):** Strictly Read-Only (`0` files modified)  
> **Final Decision:** **`PHASE-00 ANDROID SMOKE TEST — PASS`**

---

## 1. Execution Summary

All six Android smoke test stages and all automated static/unit verification suites completed on a physical Android 12 device (`OPPO CPH2269`) after resolving a Windows SDK path-with-spaces NDK linker issue via `subst` without modifying application code.

| Stage / Verification | Result | Notes |
|---|---|---|
| **Test 1 — Android Prebuild** | **PASS** | `npx expo prebuild --platform android --clean` exited `0`; verified `com.finzera.app`, `allowBackup="false"`, `useSQLCipher=true`, plugins & `MainApplication.kt` |
| **Test 2 — Android Debug Build** | **PASS** | Initial build failed on Windows NDK path spaces (`std::__ndk1::...` undefined symbols); resolved via `subst S:` + `.cxx` clean; `assembleDebug` exited `0` (`app-debug.apk` `227,240,877` B) |
| **Test 3 — Install on Android** | **PASS** | Installed via `adb install -r` on `OPPO CPH2269` (`LRDYR8SKTW6HFE4D`); `package:com.finzera.app` & launcher activity `com.finzera.app/.MainActivity` verified |
| **Test 4 — Application Launch** | **PASS** | Cold start rendered centered `Finzera` root UI (`PID 26484`, Fabric + Hermes); zero fatal JS/native exceptions |
| **Test 5 — Runtime Stability** | **PASS** | Process stayed open (`TOTAL PSS 220,955 KB`), survived `HOME`/foreground resume (`143 ms`), Android `BACK`, and reopen (`156 ms`, `PID 26484`) with zero crashes |
| **Test 6 — Native Plugin Verification** | **PASS** | Registered & compiled (`FlagSecureModule.kt`, `FlagSecurePackage.kt`, `GoogleDriveAuthModule.kt`, `GoogleDriveAuthPackage.kt`, `MainApplication.kt`, `libcrypto.so` multi-ABI extraction). End-to-end SQLCipher/Drive runtime flows remain `PHASE-01`+ (`OUT OF SCOPE`) |
| **TypeScript (`npm run typecheck`)** | **PASS** | `tsc --noEmit` exited `0` |
| **ESLint (`npm run lint`)** | **PASS** | `eslint "src/**/*.{ts,tsx}" "tests/**/*.{ts,tsx}"` exited `0` |
| **Jest (`npm test -- --verbose`)** | **PASS** | `5/5` suites, `23/23` tests passed, `0` skipped |

---

## 2. Environment Details

| Component | Observed Value |
|---|---|
| **Host OS** | Windows 11 `10.0` `amd64` |
| **Expo / React Native / TypeScript** | Expo `55.0.32`, React Native `0.83.10`, React `19.2.0`, TypeScript `~5.9.2` |
| **Java CLI (`java -version`)** | `23.0.2` (`build 23.0.2+7-58`) |
| **Gradle Launcher JVM (`JAVA_HOME`)** | `C:\Program Files\Java\jdk-19` (`19.0.2+7-44`) |
| **Gradle / Kotlin** | Gradle `9.0.0`, Kotlin `2.2.0` (project configured Kotlin `2.1.20`, KSP `2.1.20-2.0.1`) |
| **Android SDK Config** | `minSdk 24`, `compileSdk 36`, `targetSdk 36`, `buildTools 36.0.0`, `ndk 27.1.12297006` |
| **SDK Paths** | `ANDROID_HOME=C:\Users\EZHIL SELVAN P\AppData\Local\Android\Sdk` (Note: pre-existing `ANDROID_SDK_ROOT=C:\AndroidSDK` did not exist; Gradle used `$env:ANDROID_HOME` and `subst S:` for CMake build) |
| **Physical Test Device** | `OPPO CPH2269` (`serial: LRDYR8SKTW6HFE4D`, `product: CPH2269`, `device: OP4F97`) |
| **Device Android OS / ABI** | Android `12` (API `31`), `arm64-v8a` |

---

## 3. Android Prebuild Results (Test 1)

- **Command:** `$env:CI='1'; npx expo prebuild --platform android --clean`
- **Outcome:** **PASS** (`✔ Finished prebuild`, exit code `0`)
- **Verified Outputs:**
  - `android/app/build.gradle`: `namespace 'com.finzera.app'`, `applicationId 'com.finzera.app'`, OpenSSL block (`@finzera/sqlcipher-openssl-start`, `finzeraOpensslPackage`, `copyFinzeraOpenSslJniLibs`), Google Auth dependency (`play-services-auth:21.3.0`).
  - `android/gradle.properties`: `expo.sqlite.useSQLCipher=true`, `newArchEnabled=true`, `hermesEnabled=true`.
  - `android/app/src/main/AndroidManifest.xml`: `android:allowBackup="false"`.
  - Kotlin sources under `android/app/src/main/java/com/finzera/app/`: `FlagSecureModule.kt`, `FlagSecurePackage.kt`, `GoogleDriveAuthModule.kt`, `GoogleDriveAuthPackage.kt`.
  - `MainApplication.kt`: registers `add(FlagSecurePackage())` and `add(GoogleDriveAuthPackage())`.

---

## 4. Debug Build Results (Test 2)

- **Initial Failure Diagnosed:**
  - Initial `gradlew.bat assembleDebug` failed at `:expo-modules-core:buildCMakeDebug[arm64-v8a]` and `:expo-sqlite:buildCMakeDebug[arm64-v8a]` with `ld.lld: error: undefined symbol: std::__ndk1::...` and `operator delete(void*)`.
  - Root cause verified in `CMakeCXXCompiler.cmake`: spaces in `C:\Users\EZHIL SELVAN P\AppData\Local\Android\Sdk` caused CMake's NDK implicit-library probe to drop `c++;m;` (`CMAKE_CXX_IMPLICIT_LINK_LIBRARIES="-l:libunwind.a;dl;c;-l:libunwind.a;dl"` instead of `"c++;m;-l:libunwind.a;dl;c;-l:libunwind.a;dl"`).
- **Resolution & Re-Run:**
  - Mapped `subst S: "C:\Users\EZHIL SELVAN P\AppData\Local\Android\Sdk"`, cleared `.cxx` caches under `node_modules/*/android/.cxx` and `android/`, set `$env:ANDROID_HOME = "S:\"`, `$env:ANDROID_SDK_ROOT = "S:\"`, and ran `gradlew.bat -p "D:\learning\finzera\android" assembleDebug --console=plain`.
  - Cleaned up `subst S: /D` after build verification.
- **Outcome:** **PASS** (`BUILD SUCCESSFUL in 37m 26s`, `452 actionable tasks: 206 executed, 246 up-to-date`).
- **Artifacts Generated:**
  - APK: `android/app/build/outputs/apk/debug/app-debug.apk` (`227,240,877` bytes).
  - Extracted SQLCipher OpenSSL `libcrypto.so` across all 4 ABIs (`arm64-v8a` `5,755,512` B, `armeabi-v7a` `4,235,428` B, `x86` `4,662,888` B, `x86_64` `5,954,584` B).
  - Zero Kotlin/Java compilation errors (`:app:compileDebugKotlin` & `:app:compileDebugJavaWithJavac` passed) and zero duplicate `.so` conflicts.

---

## 5. APK Installation Results (Test 3)

- **Connected Device:** `LRDYR8SKTW6HFE4D device product:CPH2269 model:CPH2269 device:OP4F97`
- **Command:** `adb -s LRDYR8SKTW6HFE4D install -r D:\learning\finzera\android\app\build\outputs\apk\debug\app-debug.apk`
- **Outcome:** **PASS** (`Performing Streamed Install` -> `Success`)
- **Package Verification (`pm list packages` / `dumpsys package` / `resolve-activity`):**
  - Package: `package:com.finzera.app`
  - Launcher Activity: `com.finzera.app/.MainActivity`
  - Version: `versionName=0.1.0`, `versionCode=1`, `minSdk=24`, `targetSdk=36`, `primaryCpuAbi=arm64-v8a`
  - Flags: `flags=[ DEBUGGABLE HAS_CODE ALLOW_CLEAR_USER_DATA ]` (`ALLOW_BACKUP` disabled cleanly)

---

## 6. Mobile Launch Results (Test 4)

- **Metro Bundling:** Started `npx expo start --port 8081` (`CI=1`) with `adb reverse tcp:8081 tcp:8081`; bundled `index.js` (`701 modules` in `21768ms`; subsequent request `95ms`).
  - *Note:* First launch while Metro was still performing the 21.7s cold compile hit a transient HTTP bundle `EOFException` redbox; cold relaunch (`am force-stop` + `am start -W`) against the warmed Metro server loaded cleanly.
- **Launch Metrics:** `LaunchState: COLD`, `TotalTime: 3552 ms`, `PID: 26484`.
- **Logcat Evidence:**
  - Loaded `libhermesvm.so`, `libhermestooling.so`, and `libexpo-modules-core.so` (`ok`).
  - `I/ReactNativeJS(26484): Running "main" with {"rootTag":1,"initialProps":{},"fabric":true}`.
  - Non-fatal dev notice only: `W/ReactNativeJS(26484): Cannot connect to Expo CLI.` (expected when Metro runs under `CI=1`; displayed LogBox warning banner at bottom).
  - Zero fatal JS errors, zero `AndroidRuntime` fatal exceptions.
- **UI Verification:**
  - `uiautomator dump` verified `<node index="2" text="Finzera" class="android.widget.TextView" package="com.finzera.app" bounds="[308,779][411,821]" />`.
  - Captured device launch screenshot: ![Finzera Launch Screenshot](./assets/phase-00-android-launch.png)

---

## 7. Runtime Stability Results (Test 5)

| Check | Observed Result |
|---|---|
| **App stays open** | `pidof com.finzera.app` remained `26484`; `dumpsys meminfo`: `TOTAL PSS 220,955 KB` (`Native Heap 71,588 KB`, `Dalvik Heap 7,234 KB`) |
| **Background transition (`KEYCODE_HOME`)** | Focus switched cleanly to `com.android.launcher/com.android.launcher.Launcher` |
| **Foreground resume (`am start -W`)** | `LaunchState: HOT`, `TotalTime: 143 ms`, focus restored to `com.finzera.app/.MainActivity` |
| **Android Back (`KEYCODE_BACK`)** | Exited root task cleanly to `com.android.launcher` without crash or ANR dialog |
| **Reopen after Back** | `LaunchState: HOT`, `TotalTime: 156 ms`, `PID 26484` preserved, `Finzera` UI present |
| **Crash Logcat (`AndroidRuntime:E ReactNativeJS:E DEBUG:F libc:F`)** | `0` error/fatal entries |

---

## 8. Native Plugin Verification (Test 6)

> **Boundary Clarification:** This verifies deterministic code generation, Gradle packaging, Kotlin compilation, and `MainApplication.kt` registration. Calling native module methods or opening encrypted SQLCipher / Google OAuth flows in runtime is deferred to `PHASE-01`+ (`OUT OF SCOPE` for `PHASE-00`).

1. **`FlagSecureModule.kt` & `FlagSecurePackage.kt`:** Generated under `com.finzera.app`, exposes `FinzeraFlagSecure` (`setFlagSecureEnabled`), registered in `MainApplication.kt`, compiled cleanly in `:app:compileDebugKotlin`.
2. **`GoogleDriveAuthModule.kt` & `GoogleDriveAuthPackage.kt`:** Generated under `com.finzera.app`, exposes `FinzeraGoogleAuth` (`isPlayServicesAvailable`, `authorizeDriveAppData`, `clearToken` scoped to `drive.appdata`), `play-services-auth:21.3.0` linked, registered in `MainApplication.kt`, compiled cleanly in `:app:compileDebugKotlin`.
3. **SQLCipher OpenSSL Packaging (`withSqlCipherOpenSsl.js`):** Configured `finzeraOpensslPackage` (`io.github.ronickg:openssl:3.3.2-1`), `copyFinzeraOpenSslJniLibs` task ran, `libcrypto.so` packaged across all 4 ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`) without duplicate library errors.

---

## 9. Automated Static & Unit Test Results

Executed after all smoke test operations and cleanup:

- **`npm run typecheck` (`tsc --noEmit`):** **PASS** (`0` errors). *(Note: `npx expo start` added `"extends": "expo/tsconfig.base"` to `tsconfig.json`; all strict flags remain enabled and enforced.)*
- **`npm run lint` (`eslint "src/**/*.{ts,tsx}" "tests/**/*.{ts,tsx}"`):** **PASS** (`0` errors, `0` warnings).
- **`npm test -- --verbose`:** **PASS** — `5/5` test suites, `23/23` tests passed, `0` skipped:
  - `tests/unit/core/MoneyMinorUnits.test.ts` (13 tests)
  - `tests/unit/core/LocalDate.test.ts` (4 tests)
  - `tests/unit/core/AppError.test.ts` (2 tests)
  - `tests/unit/core/Logger.test.ts` (3 tests)
  - `tests/unit/plugins/ConfigPlugins.test.ts` (1 test)

---

## 10. Issues Discovered, Fixes Applied & Outstanding Notes

1. **Windows SDK Space-in-Path NDK Linker Failure (Environment Workaround Applied):** `C:\Users\EZHIL SELVAN P\AppData\Local\Android\Sdk` caused CMake NDK compiler detection to drop `c++;m;`. Resolved for the build using `subst S:` + `.cxx` clean; `subst S:` was unmounted afterward. Local Windows developers with spaces in `%LOCALAPPDATA%` should map a space-free drive or move the Android SDK to a space-free path before running local NDK builds.
2. **`ANDROID_SDK_ROOT=C:\AndroidSDK` Mismatch (Environment Note):** Machine `ANDROID_SDK_ROOT` points to non-existent `C:\AndroidSDK` while `ANDROID_HOME` points to the actual SDK (`C:\Users\EZHIL SELVAN P\AppData\Local\Android\Sdk`). Setting `ANDROID_SDK_ROOT=$ANDROID_HOME` (or space-free `subst` drive) in shell ensures Gradle finds the valid SDK cleanly.
3. **`tsconfig.json` Auto-Update by Expo CLI:** `npx expo start` appended `"extends": "expo/tsconfig.base"` to `tsconfig.json`; verified `typecheck`, `lint`, and `jest` continue passing with all strict rules active.
4. **Transient Cold-Bundle `EOFException`:** First-ever cold launch before Metro finished initial 21.7s JS compilation hit a `BundleDownloader` `EOFException` redbox; cold relaunch once Metro cached `index.js` passed immediately.

---

## 11. Final Acceptance Decision

**`PHASE-00 ANDROID SMOKE TEST — PASS`**

All `PHASE-00` prebuild, Android debug build, physical device installation, launch, runtime stability, native plugin registration/packaging, TypeScript, ESLint, and Jest criteria passed. **`PHASE-01` remains stopped and awaits explicit owner authorization.**
