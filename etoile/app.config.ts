import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * App identity (SPEC §20.1).
 *
 * `android.package` is PERMANENT once the first APK is installed: changing it creates a
 * different app and the user loses local data. Confirmed by the owner on 2026-11-28
 * (docs/decisions.md, D-007). Never change it.
 */
const ANDROID_PACKAGE = 'com.evgeniy.etoile';
const IOS_BUNDLE_IDENTIFIER = 'com.evgeniy.etoile';

const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appEnv === 'development' ? 'ÉTOILE Dev' : 'ÉTOILE',
  slug: 'etoile',
  scheme: 'etoile',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#FFF7E6',
  ios: {
    bundleIdentifier: IOS_BUNDLE_IDENTIFIER,
    supportsTablet: false,
    // Permission strings are added with the features that need them (Phase 3, 7, 9).
  },
  android: {
    package: ANDROID_PACKAGE,
    // versionCode is managed remotely by EAS (eas.json → appVersionSource: remote).
    adaptiveIcon: {
      backgroundColor: '#9A5560',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Reminders at the minute (SPEC §16, D-044): without exact-alarm access Android 12+ fires them
    // inexactly. USE_EXACT_ALARM (13+) is granted at install; Play restricts it to calendar / alarm
    // apps, which does not apply to a sideloaded APK. SCHEDULE_EXACT_ALARM covers Android 12.
    permissions: [
      'android.permission.USE_EXACT_ALARM',
      'android.permission.SCHEDULE_EXACT_ALARM',
      // Lets "Allow background work" open the system prompt directly (D-045).
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ],
  },
  plugins: [
    // Local release builds signed with the ÉTOILE key from user Gradle properties (D-046).
    './plugins/withReleaseSigning',
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        // ÉTOILE ✦ wordmark (approved design 02-splash), sized to stay inside Android 12's
        // circular splash-icon mask. Tagline and motion belong to the JS splash (Phase 8).
        backgroundColor: '#FFF7E6',
        image: './assets/images/splash-wordmark.png',
        imageWidth: 240,
        dark: { backgroundColor: '#1C232B', image: './assets/images/splash-wordmark-dark.png' },
      },
    ],
    '@react-native-community/datetimepicker',
    [
      'expo-image-picker',
      {
        // iOS asks for photo access; Android 13+ uses the system photo picker (no permission).
        photosPermission:
          'ÉTOILE attaches the images you choose to your notes, journal and projects.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    [
      // Local reminders (SPEC §16). The small icon must be a white silhouette on transparency.
      'expo-notifications',
      { icon: './assets/images/android-icon-monochrome.png', color: '#9A5560' },
    ],
    [
      // App / journal / finance lock (SPEC §17). Biometrics or the device PIN.
      'expo-local-authentication',
      {
        faceIDPermission: 'ÉTOILE uses Face ID to unlock the app, your journal and your finances.',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    appEnv,
  },
});
