# Setup: running ÉTOILE on an Android phone

All commands are for **PowerShell on Windows**. Paths assume the repository lives in
`E:\Projects\portfolio` (keep it on an ASCII path: Android's AAPT2 cannot handle non-ASCII paths).

## 1. Requirements

| Tool                  | Version / note                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------- |
| Node.js               | 24 LTS (`node -v`)                                                                            |
| npm                   | 11 (`npm -v`)                                                                                 |
| Git                   | any recent                                                                                    |
| Expo account          | free, for EAS builds (`npx eas-cli login`)                                                    |
| Android phone         | Android 10+; same Wi-Fi as the PC for development (or use `--tunnel`)                         |
| Only for local builds | JDK 17 or 21, Android SDK (Android Studio), CMake 3.31.6, Windows long paths enabled (see §5) |

## 2. Install dependencies

```powershell
cd E:\Projects\portfolio\etoile
npm install
Copy-Item .env.example .env.local   # EXPO_PUBLIC_APP_ENV=development for local work
```

Checks (the same ones CI runs):

```powershell
npm run typecheck
npm run lint
npm run format:check
npm test
npx expo export -p android          # bundles the JS for Android
```

## 3. The development build (once per native change)

ÉTOILE uses native modules (SQLite, haptics, date picker), so it does **not** run in Expo Go. You
install a small **development build** APK on the phone once; after that, code changes reach the
phone over Wi-Fi in seconds.

Build it in the cloud with EAS (no Android SDK needed on the PC):

```powershell
npx eas-cli login                                   # first time only
npx eas-cli build --profile development --platform android
```

The first build asks to create the project on Expo and to generate an Android keystore — answer
**yes** to both (EAS keeps the keystore; back it up, see `deployment.md` §4). When the build
finishes, EAS prints a link and a QR code: open it on the phone, download the APK and install it
(see `deployment.md` §5 for the "unknown apps" prompt).

A new development build is needed only when native dependencies change (a new `expo-*` module, a
config plugin, `app.config.ts` native fields). JavaScript changes never need one.

## 4. Daily development

```powershell
cd E:\Projects\portfolio\etoile
npx expo start --dev-client
```

- Phone and PC on the **same Wi-Fi**: open the "ÉTOILE Dev" app on the phone; it lists the running
  server — tap it (or scan the QR code from the terminal with the phone camera).
- Different networks, or the phone cannot see the PC (guest Wi-Fi, firewall):
  `npx expo start --dev-client --tunnel` (asks to install `@expo/ngrok` the first time).
- Windows Firewall may ask to allow Node.js on private networks — allow it, otherwise the phone
  cannot reach port 8081.
- Shake the phone (or `adb shell input keyevent 82` with USB) for the developer menu: reload,
  performance monitor, element inspector.

### Over USB instead of Wi-Fi

```powershell
adb devices                       # the phone must be listed (enable USB debugging first)
adb reverse tcp:8081 tcp:8081     # the phone reaches Metro on the PC through the cable
npx expo start --dev-client --localhost
```

### Demo data (development builds only)

Profile → **Development** → **Load demo data** opens a separate database `etoile-demo.db` filled
with sample tasks and habits; the header shows a "Demo" badge. **Back to my data** returns to your
own database, which demo mode never touches. Restarting the app always opens your own data. The
section and the sample data do not exist in the preview APK.

## 5. Local build on Windows (fallback, no EAS)

Needed only if EAS is unavailable. One-time machine setup:

1. Android Studio → SDK Manager: Android SDK Platform (API from `android/build.gradle`), Build
   Tools, NDK, **CMake 3.31.6**. Set `ANDROID_HOME` (here `E:\AndroidSdk`) and `JAVA_HOME` (JDK 17
   or 21).
2. Enable long paths (admin PowerShell, once, then reboot):
   `New-ItemProperty -Path HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`
3. Keep Gradle's cache off the system drive (optional): `$env:GRADLE_USER_HOME = "E:\.gradle"`.

Development build on a connected phone or emulator:

```powershell
cd E:\Projects\portfolio\etoile
npx expo prebuild -p android
# prebuild rewrites android\local.properties — point Gradle at CMake 3.31.6 again:
Set-Content android\local.properties "cmake.dir=E\:\\AndroidSdk\\cmake\\3.31.6" -Encoding ascii
npx expo run:android
```

Why the CMake line: Gesture Handler's native code produces paths longer than the default CMake
3.22's `ninja` can handle on Windows (`docs/decisions.md`, D-013). The `android/` folder is
generated and not committed.

Release APK built locally: `deployment.md` §3.

## 6. Troubleshooting

| Symptom                                               | Fix                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Phone shows "Could not connect to development server" | Same Wi-Fi? Firewall allowed? Otherwise `--tunnel` or USB + `adb reverse`.         |
| Black screen for ~10 s on start (development build)   | Normal: the JS bundle is downloading from the PC. Release APKs start instantly.    |
| `Unable to resolve module` after pulling changes      | `npm install`, then `npx expo start --dev-client --clear`.                         |
| Native module missing ("Cannot find native module")   | A native dependency changed: build and install a new development APK (§3).         |
| Local Gradle build fails with a 260-character path    | Long paths not enabled, or `cmake.dir` missing in `android\local.properties` (§5). |
