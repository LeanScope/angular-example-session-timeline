import type { RecordingEntry } from './repository-recording';

/**
 * The field key under which the entry choreo's 🍱 Inventory keeps the released recordings
 * (facet ⏺️ Released recordings). Found by this key, never by the row's label.
 */
export const RELEASED_FIELD = 'availableSessions';

interface InventoryRow {
  values?: Record<string, unknown> | null;
  schema?: {
    properties?: Record<string, { items?: { oneOf?: { const?: unknown; title?: unknown }[] | null } | null } | null> | null;
  } | null;
}

/**
 * The released recordings an `inventory` frame carries: the guids kept under `availableSessions`,
 * titled by the schema's `oneOf` (`{ const: guid, title }`), in the order kept. The session sends
 * it first thing (and replays it to a late subscriber), even though no step asks for it.
 *
 * Anything else (no such row, no answer yet, a value that is not an array of strings) is
 * "nothing released": `[]`, not an error. There is no fallback to listing every recording.
 */
export function releasedFromInventory(data: unknown): RecordingEntry[] {
  const rows = (data as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) return [];
  const row = (rows as InventoryRow[]).find((r) => r?.values && RELEASED_FIELD in r.values);
  const kept = row?.values?.[RELEASED_FIELD];
  if (!Array.isArray(kept) || !kept.every((g) => typeof g === 'string')) return [];

  const titles = new Map<string, string>();
  for (const option of row?.schema?.properties?.[RELEASED_FIELD]?.items?.oneOf ?? []) {
    if (typeof option?.const === 'string' && typeof option.title === 'string' && option.title.trim()) {
      titles.set(option.const.trim().toLowerCase(), option.title.trim());
    }
  }
  const guids = [...new Set((kept as string[]).map((g) => g.trim()).filter(Boolean))];
  return guids.map((guid) => ({ guid, title: titles.get(guid.toLowerCase()) ?? guid }));
}
