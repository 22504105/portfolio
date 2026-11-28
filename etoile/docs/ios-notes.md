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
- **Haptics**: `selectionAsync()` on the "+" button and on undo / quantity changes,
  `notificationAsync(Success)` when a task or habit is completed (Phase 1c). Check it feels right on
  iPhone.
- **Keyboard**: onboarding and the quick-create forms use `KeyboardAvoidingView` with
  `behavior="padding"` on both platforms (Android edge-to-edge). Check the Save button and the
  focused field stay visible above the iOS keyboard, including the predictive bar.
- **Onboarding back**: Android's hardware back steps back through onboarding (`BackHandler`); iOS
  needs only the header chevron (swipe-back is disabled on that screen).
- **Fonts**: both families are loaded with `expo-font` at runtime; consider embedding them with
  the `expo-font` config plugin for a faster first frame on both platforms.
- **Bundle identifier**: `com.evgeniy.etoile` (same as Android, D-007).
- **Backups (Phase 2)**: export uses the system share sheet (`expo-sharing`, UTI `public.json`) and
  restore uses the document picker (`expo-document-picker`); check that iOS lists `.json` files from
  Files / iCloud Drive and that the share sheet offers "Save to Files".
- **Time grid**: the week and day views use `Pressable` `locationY` for slot taps and a nested
  `ScrollView` for the week; check scrolling feel and slot accuracy on iPhone.
- **Drag reorder** (`ReorderableList`): long-press activation inside a `ScrollView`; check it does
  not fight the scroll gesture or iOS long-press menus.
- **Photos (Phase 3)**: `expo-image-picker` with `photosPermission` set in `app.config.ts`; iOS shows
  the limited-library prompt. Check multi-select, HEIC files (the copy keeps the extension) and that
  images in `documents/attachments` survive app updates.
- **Markdown editor**: the toolbar blurs the input before formatting to commit the keyboard's
  composition (Gboard); check iOS predictive text and that focus returns smoothly.
