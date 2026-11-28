# iOS notes (for Phase 9)

Things known to need attention on iPhone. Android is the only tested platform until Phase 9.

- **Date / time fields** (`DateTimeFields.tsx`): Android uses the native dialog; iOS shows the
  native inline/spinner picker inside our `Dialog`. Needs a visual pass and a check of the inline
  calendar colours (`accentColor`) in dark mode.
- **Dialog** uses React Native `Modal` with `statusBarTranslucent` / `navigationBarTranslucent`
  (Android props); check the status bar style on iOS.
- **Bottom sheets** (own `Modal`-based sheet, D-012): check keyboard handling in forms, the home
  indicator inset and the drag-to-close gesture inside a `Modal` on iOS.
- **Tab bar**: bottom inset comes from safe-area insets; check the home indicator spacing and that
  the "+" stays centred with Dynamic Type at large sizes.
- **Haptics**: `Haptics.selectionAsync()` on the "+" button; add impact feedback on completion
  (Phase 1c) and check it feels right on iPhone.
- **Fonts**: both families are loaded with `expo-font` at runtime; consider embedding them with
  the `expo-font` config plugin for a faster first frame on both platforms.
- **Bundle identifier**: `com.etoile.planner` proposed (same as Android), pending confirmation.
