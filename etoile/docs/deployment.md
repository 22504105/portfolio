# Deployment: building and installing APKs

ÉTOILE ships as an **APK installed directly on the phone** (no Play Store, no AAB). Two kinds of
APK exist (`eas.json`):

| Profile       | What it is                                                         | `EXPO_PUBLIC_APP_ENV` | App name   |
| ------------- | ------------------------------------------------------------------ | --------------------- | ---------- |
| `development` | Development build: loads JS from `npx expo start --dev-client`     | `development`         | ÉTOILE Dev |
| `preview`     | The real app for everyday use: JS embedded, works offline, no demo | `production`          | ÉTOILE     |

Both use the package `com.evgeniy.etoile` — **permanent** (`docs/decisions.md`, D-007). Never
change it: a different package is a different app and the phone keeps the old data in the old one.

All commands are PowerShell, from `E:\Projects\portfolio\etoile`.

## 1. One-time EAS setup

```powershell
npx eas-cli login                 # Expo account (free plan is enough)
npx eas-cli init                  # links the project; writes extra.eas.projectId into the config
```

`eas init` asks to add the project id to the app config. `app.config.ts` is a TypeScript config,
so EAS prints the value instead of writing it — add it under `extra.eas.projectId` in
`app.config.ts` and commit that change (the id is not a secret).

The free plan has a monthly build quota and a queue; build only when needed.

## 2. Build with EAS

```powershell
# Development build (install once; rebuild only after native changes)
npx eas-cli build --profile development --platform android

# Preview build (the everyday app)
npx eas-cli build --profile preview --platform android
```

- The first build asks **"Generate a new Android Keystore?"** → **Yes**. EAS stores it.
- `versionCode` is managed by EAS (`appVersionSource: remote`); `preview` increments it on every
  build, so each new APK installs over the previous one. `version` (shown in Profile → About) comes
  from `app.config.ts` — raise it for releases (`0.1.0` → `0.2.0`).
- When the build finishes you get a download link and a QR code; the APK also stays listed on
  expo.dev under the project's builds.

## 3. Local release build (fallback)

Use only if EAS is unavailable. It must be signed with **the same keystore EAS uses** (§4),
otherwise the APK will not install over an existing ÉTOILE and the user would have to uninstall —
losing local data.

1. Download the keystore from EAS (§4) and keep it **outside the repository**, e.g.
   `E:\Secure\etoile\etoile-upload.jks`.
2. Put the signing values in your user Gradle properties, never in the repo —
   `E:\.gradle\gradle.properties` if `GRADLE_USER_HOME=E:\.gradle`, otherwise
   `%USERPROFILE%\.gradle\gradle.properties`:

   ```properties
   ETOILE_STORE_FILE=E:/Secure/etoile/etoile-upload.jks
   ETOILE_STORE_PASSWORD=...
   ETOILE_KEY_ALIAS=...
   ETOILE_KEY_PASSWORD=...
   ```

3. Generate the native project and point it at CMake 3.31.6 (see `setup.md` §5):

   ```powershell
   $env:EXPO_PUBLIC_APP_ENV = "production"     # no dev tools, no demo data in the bundle
   npx expo prebuild -p android --clean
   Set-Content android\local.properties "cmake.dir=E\:\\AndroidSdk\\cmake\\3.31.6" -Encoding ascii
   ```

4. In `android\app\build.gradle`, add a release signing config that reads those properties and use
   it for `release` (the generated file signs release with the debug key by default):

   ```groovy
   signingConfigs {
       release {
           storeFile file(ETOILE_STORE_FILE)
           storePassword ETOILE_STORE_PASSWORD
           keyAlias ETOILE_KEY_ALIAS
           keyPassword ETOILE_KEY_PASSWORD
       }
   }
   buildTypes {
       release {
           signingConfig signingConfigs.release
           // keep the generated minify / shrink settings
       }
   }
   ```

5. Raise `versionCode` above the last installed APK (`android\app\build.gradle`,
   `defaultConfig.versionCode`; EAS shows the current value with
   `npx eas-cli build:version:get -p android`).
6. Build:

   ```powershell
   cd android
   $env:GRADLE_USER_HOME = "E:\.gradle"
   .\gradlew.bat assembleRelease
   # APK: android\app\build\outputs\apk\release\app-release.apk
   ```

The `android/` folder is generated and git-ignored; steps 3–5 repeat after every `prebuild --clean`.

## 4. Signing key backup — do this after the first EAS build

The keystore is the app's identity. **Losing it means no update can ever install over the current
app**; the only way forward would be uninstalling, which deletes all local data on the phone.

```powershell
npx eas-cli credentials -p android
# → production / preview profile → Keystore → "Download existing keystore"
```

EAS saves a `.jks` file and shows the alias and passwords. Store the file **and** the passwords
offline in two places (e.g. an encrypted USB stick and a password manager). Never commit them, never
put them in `EXPO_PUBLIC_*` variables or `.env` files of the app.

## 5. Installing the APK on the phone

1. Open the EAS link / QR code on the phone (or copy the APK to the phone) and download the file.
2. Tap the downloaded APK. Android asks to **allow installing unknown apps** for the browser or file
   manager you used: Settings → allow from this source → back → Install.
3. **Play Protect** may warn that the app is unknown — expected for apps installed outside Google
   Play: choose "Install anyway" (the wording differs by phone).
4. Open ÉTOILE. The first launch shows onboarding; everything is stored on the phone.
5. **Reminders:** set the first reminder, allow notifications, then in Profile → Notifications tap
   **Allow background work** if the "Reminders may be late" note is shown (or: Settings → Apps →
   ÉTOILE → Battery → Unrestricted). On Samsung, Xiaomi and Huawei phones reminders are otherwise
   delayed or lost while the app is in the background (D-045).

Installing via USB instead: `adb install -r path\to\app.apk` (`-r` keeps the data).

## 6. Updates

A new APK installs **over** the old one and keeps all data when:

- it has the **same package** (`com.evgeniy.etoile`),
- it is signed with the **same keystore**,
- its **versionCode is higher** (EAS `preview` does this automatically).

Database migrations run automatically on the first start of the new version, inside one
transaction; if a migration fails, the old data stays untouched and the app shows an error screen
instead of losing anything.

Never uninstall to "fix" an update problem — that deletes the local data. Check the three points
above instead.

## 7. The preview APK (version 1.0.0)

The release command — **uses one build from the EAS monthly quota, run it yourself**:

```powershell
npx eas-cli build --profile preview --platform android
```

Before the first preview build, decide the signing key (§8) — it can never change afterwards.

## 8. Moving from the build that is on the phone now

The phone currently has **"ÉTOILE Dev"**: a local release build of the development configuration,
signed with the generated `android/app/debug.keystore`. Any APK signed with another key — the EAS
keystore or a new release keystore — **cannot install over it**. The switch therefore needs one
uninstall, and uninstalling deletes the local database. Do it like this:

1. Make sure the data is safe: Profile → Account shows **Synced** (everything is on the server),
   and Profile → Data → **Export JSON** to keep a copy outside the phone.
2. Uninstall ÉTOILE Dev.
3. Install the new APK, sign in with the same account: the data comes back from the server (or
   restore the JSON copy in Profile → Data).
4. Allow notifications and background work again (§5, step 5).

After that, every later APK with the same key and a higher versionCode installs over it and keeps
the data.

## 9. Known limitations (1.0.0)

- **Android only**, installed as an APK; no Play Store. iPhone is Phase 9.
- **Reminders are best effort.** Exact alarms are requested (D-044), but battery optimisers can
  still delay or drop them unless background work is allowed (D-045). A reminder deferred by the
  phone can also arrive late after its record was changed or deleted.
- **App / journal / finance lock** is access protection, not encryption of the stored data.
- **Sync:** the newest edit wins; the other version is kept (notes and journal as a copy, the rest
  in Data → Sync conflicts). No real-time collaboration.
- **Search** covers titles, names, descriptions and note / journal text; attachments and tags are
  not searched. Journal and transactions are hidden from search while locked.
- **Images** in notes, journal and projects sync only for signed-in users; the JSON backup keeps
  their records, not the image files.
- Email confirmation and password reset depend on Supabase's built-in mailer (low hourly limit)
  until a custom SMTP is configured.
