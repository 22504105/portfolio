import { create } from 'zustand';

import type { Language } from '@/i18n';

/**
 * Onboarding progress (SPEC §4: Zustand holds UI-only state such as onboarding progress). Kept
 * outside the screen because choosing a language remounts the whole tree (D-023); the draft and
 * the current step survive that. Nothing here is persisted until "Start using ÉTOILE".
 */
export type OnboardingStep = 0 | 1 | 2 | 3 | 4;

export type OnboardingDraft = {
  name: string;
  language: Language;
  interests: string[];
  weekStart: number;
  timeFormat: '24h' | '12h';
  plannerStart: string;
  plannerEnd: string;
  currency: string;
};

type OnboardingState = {
  step: OnboardingStep;
  draft: OnboardingDraft | null;
  setStep: (step: OnboardingStep) => void;
  start: (initial: OnboardingDraft) => void;
  update: (patch: Partial<OnboardingDraft>) => void;
  reset: () => void;
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  step: 0,
  draft: null,
  setStep: (step) => set({ step }),
  start: (initial) => set((s) => (s.draft ? s : { draft: initial })),
  update: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : s)),
  reset: () => set({ step: 0, draft: null }),
}));
