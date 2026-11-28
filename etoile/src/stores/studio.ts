import { create } from 'zustand';

/** UI-only Studio state (SPEC §4): the open section survives tab switches and returning from an editor. */
export type StudioSection = 'overview' | 'projects' | 'notes' | 'journal' | 'ideas';

export const useStudioStore = create<{
  section: StudioSection;
  setSection: (section: StudioSection) => void;
}>((set) => ({
  section: 'overview',
  setSection: (section) => set({ section }),
}));
