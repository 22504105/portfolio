import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * App identity (SPEC §20.1).
 *
 * `android.package` is PERMANENT once the first APK is installed: changing it creates a
 * different app and the user loses local data. The value below is the proposal from the
 * spec and is awaiting the owner's confirmation (see docs/decisions.md, D-007).
 */
const ANDROID_PACKAGE = 'com.etoile.planner';
const IOS_BUNDLE_IDENTIFIER = 'com.etoile.planner';

const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'development';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appEnv === 'development' ? 'ÉTOILE Dev' : 'ÉTOILE',
  slug: 'etoile',
  scheme: 'etoile',
  version: '0.1.0',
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
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FFF7E6',
        image: './assets/images/splash-icon.png',
        imageWidth: 96,
        dark: { backgroundColor: '#1C232B', image: './assets/images/splash-icon.png' },
      },
    ],
    '@react-native-community/datetimepicker',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    appEnv,
  },
});
