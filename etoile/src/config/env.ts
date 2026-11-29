/**
 * Build-time environment. `EXPO_PUBLIC_APP_ENV` is inlined by Babel at build time (development APK
 * and Metro: "development"; preview APK: "production"), so release-only branches are removed by
 * the minifier together with everything they require. Unset counts as production (safe default:
 * a release built without the variable never shows development tools).
 */
export const APP_ENV = process.env.EXPO_PUBLIC_APP_ENV ?? 'production';

/** True in Metro development and in the EAS `development` profile; false in the preview APK. */
export const isDevEnv: boolean = __DEV__ || APP_ENV === 'development';

/**
 * Feature flags (SPEC §16). `notifications` is on since Phase 7: reminder fields are shown in the
 * forms because reminders now fire.
 */
export const features = {
  notifications: true,
} as const;
