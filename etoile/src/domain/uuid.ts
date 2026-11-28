/**
 * RFC 4122 version-5 UUIDs (SHA-1 of a namespace + name), synchronous and dependency-free so the
 * repositories (which are synchronous) can derive ids for rows with a natural key. Two devices that
 * create "the same" row offline (the preferences of a user, the category "Food", a habit log for a
 * day) then produce the same id, and sync merges them by last-write-wins instead of failing on a
 * unique constraint (decision D-041).
 */

/** Fixed namespace for ÉTOILE ids (random, generated once). */
export const ETOILE_NAMESPACE = '6f1c4c4e-8f7a-4d0b-9a55-2d3c1b8e7a90';

function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    let c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else {
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
  }
  return out;
}

/** SHA-1 (FIPS 180-4) of a byte array; returns 20 bytes. */
export function sha1(bytes: readonly number[]): number[] {
  const ml = bytes.length * 8;
  const msg = [...bytes, 0x80];
  while (msg.length % 64 !== 56) msg.push(0);
  for (let i = 7; i >= 0; i--) msg.push(i >= 4 ? 0 : (ml >>> (i * 8)) & 0xff);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array<number>(80);
  for (let off = 0; off < msg.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] =
        (msg[off + 4 * i] << 24) |
        (msg[off + 4 * i + 1] << 16) |
        (msg[off + 4 * i + 2] << 8) |
        msg[off + 4 * i + 3];
    }
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].flatMap((h) => [
    (h >>> 24) & 255,
    (h >>> 16) & 255,
    (h >>> 8) & 255,
    h & 255,
  ]);
}

function parseUuid(uuid: string): number[] {
  const hex = uuid.replace(/-/g, '');
  return Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

/** UUID v5 of `name` in `namespace` (defaults to the ÉTOILE namespace). */
export function uuidV5(name: string, namespace: string = ETOILE_NAMESPACE): string {
  const hash = sha1([...parseUuid(namespace), ...utf8(name)]).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Natural keys of tables whose rows must be unique per user (mirrors the unique indexes). The
 * returned string is hashed into the row id; null = no natural key for this row (random id).
 */
const NATURAL_KEYS: Record<
  string,
  (row: Record<string, unknown>, userId: string) => string | null
> = {
  user_preferences: (_r, u) => `${u}|user_preferences`,
  profiles: (_r, u) => `${u}|profiles`,
  notification_settings: (r, u) => `${u}|notification_settings|${String(r.category)}`,
  categories: (r, u) => `${u}|categories|${String(r.scope)}|${String(r.name)}`,
  tags: (r, u) => `${u}|tags|${String(r.name).toLowerCase()}`,
  daily_reflections: (r, u) => `${u}|daily_reflections|${String(r.date)}`,
  habit_logs: (r) => `habit_logs|${String(r.habitId)}|${String(r.logDate)}`,
  event_exceptions: (r) => `event_exceptions|${String(r.eventId)}|${String(r.originalStartAt)}`,
  note_tags: (r) => `note_tags|${String(r.noteId)}|${String(r.tagId)}`,
  journal_entry_tags: (r) => `journal_entry_tags|${String(r.journalEntryId)}|${String(r.tagId)}`,
  transactions: (r) =>
    r.recurringId && r.occurrenceDate
      ? `transactions|${String(r.recurringId)}|${String(r.occurrenceDate)}`
      : null,
};

/** Deterministic id for a row with a natural key, or null. */
export function naturalId(
  tableName: string,
  row: Record<string, unknown>,
  userId: string,
): string | null {
  const key = NATURAL_KEYS[tableName]?.(row, userId);
  return key ? uuidV5(key) : null;
}

export function hasNaturalKey(tableName: string): boolean {
  return tableName in NATURAL_KEYS;
}
