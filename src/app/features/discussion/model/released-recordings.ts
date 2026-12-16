import type { RecordingEntry } from './repository-recording';

/** The `key` of the published query that lists the released recordings (on its `IS` edge). */
export const RELEASED_QUERY_KEY = 'released-recordings';

interface StartTime {
  year?: number | null;
  month?: number | null;
  day?: number | null;
  time?: { hour?: number | null; minute?: number | null; second?: number | null } | null;
}

interface ReleasedRow {
  _guid?: string | null;
  title?: string | null;
  startTime?: StartTime | null;
}

/**
 * The released recordings, from the `data` of the published query `released-recordings`
 * (`uxmData.scenarios[] { _guid title startTime }`), in the order it answers, each once. The
 * agent server fills the query's variable from the hub's 🍱 Inventory, so nothing released means
 * no rows: `[]`, not an error. A row without a guid is left out; one without a title is titled
 * by its guid.
 */
export function releasedFromQuery(data: unknown): RecordingEntry[] {
  const rows = (data as { uxmData?: { scenarios?: unknown } } | null)?.uxmData?.scenarios;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const entries: RecordingEntry[] = [];
  for (const row of rows as ReleasedRow[]) {
    const guid = row?._guid?.trim();
    if (!guid || seen.has(guid.toLowerCase())) continue;
    seen.add(guid.toLowerCase());
    const start = startOf(row.startTime);
    entries.push({ guid, title: row.title?.trim() || guid, ...(start ? { start } : {}) });
  }
  return entries;
}

/** A LeanScope date (in UTC, `month` from 1) as an ISO time; `undefined` without a full date. */
export function startOf(value: StartTime | null | undefined): string | undefined {
  const { year, month, day } = value ?? {};
  if (!year || !month || !day) return undefined;
  const t = value?.time;
  const ms = Date.UTC(year, month - 1, day, t?.hour ?? 0, t?.minute ?? 0, t?.second ?? 0);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

const START_FORMAT = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

/** When a recording started, in the viewer's own time zone ("16.12.2026, 10:51"). */
export function formatStart(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : START_FORMAT.format(date);
}
