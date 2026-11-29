/**
 * Today's sections (SPEC §10, §18 "Appearance → dashboard sections"): the saved layout gives order
 * and visibility; sections it does not mention (new in a later version) are appended, visible; an
 * unknown or duplicate saved section is ignored.
 */
export const DASHBOARD_SECTIONS = [
  'schedule',
  'tasks',
  'habits',
  'upcoming',
  'quickNote',
  'glance',
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];
export type LayoutItem = { section: string; hidden: boolean };

export function resolveLayout(
  saved: readonly LayoutItem[],
): { section: DashboardSection; hidden: boolean }[] {
  const known = new Set<string>(DASHBOARD_SECTIONS);
  const seen = new Set<string>();
  const out: { section: DashboardSection; hidden: boolean }[] = [];
  for (const item of saved) {
    if (!known.has(item.section) || seen.has(item.section)) continue;
    seen.add(item.section);
    out.push({ section: item.section as DashboardSection, hidden: item.hidden });
  }
  for (const section of DASHBOARD_SECTIONS)
    if (!seen.has(section)) out.push({ section, hidden: false });
  return out;
}

/** Moves a section up (-1) or down (+1); returns a new list. */
export function moveSection<T extends { section: string }>(
  layout: readonly T[],
  section: string,
  delta: -1 | 1,
): T[] {
  const i = layout.findIndex((l) => l.section === section);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= layout.length) return [...layout];
  const next = [...layout];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
