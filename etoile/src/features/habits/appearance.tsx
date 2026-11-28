import { createElement } from 'react';
import {
  BookOpen,
  Droplet,
  Leaf,
  Moon,
  Music,
  PersonStanding,
  Pencil,
  Sparkles,
  type LucideIcon,
} from 'lucide-react-native';

import type { ColorKey } from '@/theme';

/**
 * Habit icons and colours offered in the habit form (approved design 20-create-habit). The habit
 * row stores the key, not the icon or hex, so the theme decides the actual colour in light and dark.
 */
export const HABIT_ICONS = {
  book: BookOpen,
  music: Music,
  pencil: Pencil,
  run: PersonStanding,
  water: Droplet,
  moon: Moon,
  sparkles: Sparkles,
  leaf: Leaf,
} as const satisfies Record<string, LucideIcon>;
export type HabitIconKey = keyof typeof HABIT_ICONS;
export const HABIT_ICON_KEYS = Object.keys(HABIT_ICONS) as HabitIconKey[];

export function isHabitIconKey(key: string | null | undefined): key is HabitIconKey {
  return !!key && key in HABIT_ICONS;
}

/** Renders a stored habit icon key; nothing for an unknown or empty key. */
export function HabitIcon({
  iconKey,
  size,
  color,
}: {
  iconKey: string | null | undefined;
  size: number;
  color: string;
}) {
  return isHabitIconKey(iconKey) ? createElement(HABIT_ICONS[iconKey], { size, color }) : null;
}

export const HABIT_COLOURS = ['rosewood', 'primary', 'blush', 'sage', 'misty', 'text'] as const;
export type HabitColour = (typeof HABIT_COLOURS)[number] & ColorKey;

export function habitColour(key: string | null | undefined): HabitColour {
  return (HABIT_COLOURS as readonly string[]).includes(key ?? '') ? (key as HabitColour) : 'sage';
}
