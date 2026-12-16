# Gridlock XO

Offline-ready Tic-Tac-Toe app with Solo AI (Casual, Clever, Grandmaster), Pass & Play, Android Device Bluetooth, Online Player IDs, and Two-Phone Direct Link (WebRTC).

## Download Android APK from GitHub

This repository includes an automated GitHub Actions workflow (`.github/workflows/build-apk.yml`) that compiles the web app into an installable Android `.apk` using Capacitor whenever code is pushed to `main` or `master`.

1. Push or sync this project to your GitHub repository.
2. Wait ~2 minutes for the **Build Android APK** action to finish under the **Actions** tab.
3. Open your repository's **Releases** page (`Releases → Gridlock XO Android APK`) and download **`Gridlock-XO.apk`** directly onto your Android phone.
4. Tap the downloaded `.apk` file on Android (enable *Install unknown apps* if prompted) to install.

## Local Development

```bash
npm install
npm run dev
```
