# Gridlock XO

Offline-ready Tic-Tac-Toe with Solo AI (Casual, Clever, Tactician, Grandmaster), Pass & Play, Android Bluetooth, Online Player IDs, and Two-Phone Direct Link (WebRTC).

## Local development

```bash
bun install
npm run dev
```

## Release an Android APK

Releases are built and signed by GitHub Actions (`.github/workflows/release-apk.yml`).

**One-time setup**

1. Create a signing key (keep the file and passwords backed up; losing them means users can't update):
   ```bash
   keytool -genkeypair -v -keystore gridlock-release.jks -alias gridlock -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Base64-encode it.
   Linux/macOS: `base64 -w0 gridlock-release.jks`
   Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("gridlock-release.jks"))`
3. In GitHub: **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64` (output of step 2)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`gridlock`)
   - `ANDROID_KEY_PASSWORD`

**Each release**

```bash
git tag v1.0.0
git push origin v1.0.0
```

In ~5 minutes **Releases** has `Gridlock-XO.apk` and a `.sha256`. Stable download link:
`https://github.com/<user>/<repo>/releases/latest/download/Gridlock-XO.apk`

You can also run the workflow manually from the **Actions** tab. Without signing secrets it produces a throwaway-signed test APK as a build artifact only, with no Release.
