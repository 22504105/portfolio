/**
 * Global search helpers (SPEC §15). Note and journal text goes through SQLite FTS5; short fields
 * (titles, names, descriptions) are matched in JS with locale-aware lower-casing, because SQLite's
 * LIKE / lower() only fold ASCII — "Эссе" must find "эссе".
 */
export const SEARCH_TYPES = [
  'tasks',
  'events',
  'notes',
  'journal',
  'ideas',
  'projects',
  'goals',
  'habits',
  'transactions',
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/** Words of the query, lower-cased; punctuation and FTS syntax characters dropped. */
export function queryTerms(query: string): string[] {
  return query
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0)
    .slice(0, 8);
}

/**
 * FTS5 MATCH expression: every term as a quoted prefix ("ess"* AND "notes"*). Quoting makes user
 * input inert (no column filters, NEAR, NOT…). Null when there is nothing to search.
 */
export function buildFtsQuery(query: string): string | null {
  const terms = queryTerms(query);
  if (!terms.length) return null;
  return terms.map((t) => `"${t.replace(/"/g, '""')}"*`).join(' AND ');
}

/** True when every term occurs (as a prefix of a word or anywhere) in one of the fields. */
export function matchesAll(
  terms: readonly string[],
  ...fields: (string | null | undefined)[]
): boolean {
  if (!terms.length) return false;
  const haystack = fields.filter(Boolean).join(' \n ').toLocaleLowerCase();
  return terms.every((t) => haystack.includes(t));
}

/** Splits text into parts with `match` flags for highlighting the first occurrence of each term. */
export function highlight(
  text: string,
  terms: readonly string[],
): { text: string; match: boolean }[] {
  if (!terms.length || !text) return [{ text, match: false }];
  const lower = text.toLocaleLowerCase();
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const i = lower.indexOf(term, from);
      if (i < 0) break;
      ranges.push([i, i + term.length]);
      from = i + term.length;
    }
  }
  if (!ranges.length) return [{ text, match: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const out: { text: string; match: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of merged) {
    if (a > pos) out.push({ text: text.slice(pos, a), match: false });
    out.push({ text: text.slice(a, b), match: true });
    pos = b;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), match: false });
  return out;
}

/** A short excerpt around the first matching term (for note / journal bodies). */
export function excerpt(text: string, terms: readonly string[], radius = 40): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const lower = flat.toLocaleLowerCase();
  const i = terms
    .map((t) => lower.indexOf(t))
    .filter((x) => x >= 0)
    .sort((a, b) => a - b)[0];
  if (i === undefined) return flat.slice(0, radius * 2);
  const start = Math.max(0, i - radius);
  const end = Math.min(flat.length, i + radius);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
