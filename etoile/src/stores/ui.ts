import { create } from 'zustand';

/**
 * UI-only state (SPEC §4: Zustand never holds persisted data).
 * The theme preference moves to `user_preferences.theme` in SQLite in Phase 1b;
 * until then it lives here for the current session.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

type UiState = {
  themePreference: ThemePreference;
  quickCreateOpen: boolean;
  setThemePreference: (preference: ThemePreference) => void;
  openQuickCreate: () => void;
  closeQuickCreate: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  themePreference: 'system',
  quickCreateOpen: false,
  setThemePreference: (themePreference) => set({ themePreference }),
  openQuickCreate: () => set({ quickCreateOpen: true }),
  closeQuickCreate: () => set({ quickCreateOpen: false }),
}));
