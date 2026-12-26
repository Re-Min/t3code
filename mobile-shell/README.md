# Soutii Mobile Shell (iOS & Android)

Native landscape-locked iOS and Android wrapper built with **Capacitor 9** (pure Swift Package Manager on iOS, zero CocoaPods; Gradle 9 on Android) embedding the full 2.5D Pixel-Art **Soutii Manor** (`apps/web/dist`) workspace.

## Architecture

- **Bundle ID / Application ID**: `com.soutii.manor`
- **Deep Links**: Custom URL schemes `soutii://pair?host=...&token=...` and `t3code://pair?pairingUrl=...` work out of the box on iOS & Android (`https://soutii.com/pair?...` universal/app links require configuring Apple Associated Domains / Android `assetlinks.json` for your signing team)
- **Orientation**: Strictly locked to landscape (`UIInterfaceOrientationLandscapeLeft/Right` on iOS + `android:screenOrientation="sensorLandscape"` on Android)
- **Native Capabilities**:
  - Tactile haptics (`@capacitor/haptics`) on plot select, open, sprout plant, harvest, and urgent alerts
  - Native local notifications (`@capacitor/local-notifications`) when plots need input, finish, or fail
  - Theme-synced edge-to-edge status bar (`@capacitor/status-bar`) and twilight launch splash (`@capacitor/splash-screen`)
  - Hardware Back button stack on Android (`@capacitor/app`) dismissing Manor overlays/inspectors before navigating back
- **Server Connectivity**: Pairs seamlessly with your Mac/PC/VPS running Soutii over HTTPS (`https://soutii.com`), Tailscale, or LAN HTTP/WS (server CORS allows `capacitor://localhost` and `https://localhost`).

## Local Development

```bash
# 1. Build the Soutii web bundle from repo root
T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build
node scripts/apply-web-brand-assets.ts production apps/web/dist

# 2. Install shell deps and sync into native iOS & Android projects
cd mobile-shell
npm install
npm run sync:all
```

### Run on iPhone / iOS Simulator (Xcode, zero CocoaPods)

```bash
cd mobile-shell
npm run ios:open
```

In Xcode: select your iPhone or iOS Simulator target, choose your Apple ID under **Signing & Capabilities** (Personal Team works for free on your own iPhone), and press **Run (`Cmd+R`)**.

### Build Android APK locally (requires JDK 21 + Android SDK)

```bash
cd mobile-shell/android
./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk
```

Set `SOUTII_ANDROID_KEYSTORE_PATH`, `SOUTII_ANDROID_KEYSTORE_PASSWORD`, `SOUTII_ANDROID_KEY_ALIAS`, and `SOUTII_ANDROID_KEY_PASSWORD` (or `SOUTII_ANDROID_KEYSTORE_BASE64` + credentials in GitHub Secrets) to sign with a stable release keystore so Android users can upgrade APKs in-place without uninstalling. When unset, Gradle falls back to debug signing for local/test installs.

## GitHub Actions Releases

Pushing a `v*.*.*` tag (or manually triggering **Soutii Mobile Release** in GitHub Actions) automatically builds and publishes:

- `Soutii-<version>-android.apk` (installable on Android phones/tablets)
- `Soutii-<version>-ios-unsigned.ipa` (for AltStore / SideStore / re-signing, plus verified Release Xcode build)
