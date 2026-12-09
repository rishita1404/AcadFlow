# AcadFlow Android App — Build & Install Guide

This guide explains how to build the **debug APK** for testing on your phone and what is needed for a **release build**.

---

## 1. Prerequisites (One-Time Setup)
1. **Node.js (v20+)** and **npm**
2. **Android Studio** (includes the Android SDK and Gradle)
   - Open Android Studio → **SDK Manager** → install **Android SDK Platform 34 (or 35)** and **Android SDK Build-Tools**.
3. **USB Debugging** on your Android phone (only needed to install directly over USB):
   - Go to **Settings → About phone** → tap **Build number** 7 times to enable Developer options.
   - Go to **Settings → Developer options** → turn on **USB debugging**.

---

## 2. Build & Install the Debug APK (Wi-Fi Testing)

### Step A: Start the backend on your laptop
Make sure your phone and laptop are on the **same Wi-Fi network**, then find your laptop's local IP address (`ipconfig` on Windows, look for `IPv4 Address`, e.g. `192.168.1.50`).

```powershell
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
*(Using `--host 0.0.0.0` allows your phone on the same Wi-Fi to reach the backend.)*

### Step B: Build the frontend and sync to Android
```powershell
cd frontend
npm install
npm run build
npx cap sync android
```

### Step C: Build the Debug APK
Option 1 — **In Android Studio (recommended for beginners):**
```powershell
npx cap open android
```
1. Wait for Gradle sync to finish (bottom status bar).
2. Connect your phone via USB (and tap **Allow USB debugging** on the phone), or create an Emulator.
3. Click the green **Run ▶** button, OR click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. When finished, click **locate** to find `app-debug.apk` (at `frontend/android/app/build/outputs/apk/debug/app-debug.apk`).

Option 2 — **From the command line:**
```powershell
cd frontend\android
.\gradlew assembleDebug
```
The APK will be at `frontend\android\app\build\outputs\apk\debug\app-debug.apk`.

### Step D: Install on your phone
- If connected via USB in Android Studio, pressing **Run ▶** installs and launches it automatically.
- Otherwise, copy `app-debug.apk` to your phone (USB, Google Drive, or WhatsApp) and tap it to install (allow **Install unknown apps** if prompted).
- On the debug login screen, enter your laptop's Wi-Fi URL in **Debug Server URL**, e.g.:
  `http://192.168.1.50:8000/api/v1`

---

## 3. What Is Needed for a Release Build (Public / Play Store)

1. **HTTPS Backend URL (`VITE_API_URL`):**
   - Release builds **require** `https://` (`src/api/client.js` blocks plain `http://` in production builds, and the debug server override UI is hidden).
   - Build with your production URL:
     ```powershell
     $env:VITE_API_URL="https://api.yourdomain.com/api/v1"
     npm run build
     npx cap sync android
     ```
2. **Restrict Backend CORS (`backend/app/main.py`):**
   - Currently `allow_origins=["*"]` for local/Wi-Fi development.
   - **Before public release**, restrict `allow_origins` to your production website and Capacitor origins:
     - `https://yourdomain.com`
     - `https://localhost` (Capacitor Android `androidScheme: "https"`)
     - `capacitor://localhost` (Capacitor iOS, if added later)
3. **Android Signing Keystore:**
   - In Android Studio, choose **Build → Generate Signed Bundle / APK**.
   - Create a `.jks` keystore file, **keep it and its passwords safe outside Git** (never commit `.jks` or `keystore.properties` into the repository).
   - Choose **release** build variant to produce a signed `.aab` (for Google Play) or `.apk`.
4. **No Secrets in App Code:**
   - Do not put API secrets, database credentials, or signing passwords in `frontend/` or `capacitor.config.json`.
