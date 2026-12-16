/**
 * The published queries a recording is read with: the members of a query bundle that the entry
 * choreo links, so a session may run them. Each one reads the SESSION repository. The app finds
 * them in the session's linked resources (`GET …/choreo/resources`) by their `key`
 * (`RECORDING_QUERY_KEYS`): the `key` parameter ❓Repository Query declares, set on each query's
 * `IS` edge (like `targetRepository`). No guid is a
 * setting, so the same build runs in every repository whose entry choreo links them.
 *
 * Matched by key, never by name: a query's name is a label an author may change. The documents
 * live in the resources' `description`; growing what is read is an authoring act there, not a
 * deploy.
 *
 * - `steps` (`scenario`): every step, its chain links and duration, no relationships.
 * - `scenario` (`scenario`): title, summary and what it attaches (the guide).
 * - `relationships` (`owners: string[]`): `{ ownerRef predicate resourceRef parameterOverrides }`.
 * - `resources` (`guids: string[]`): `{ guid line description image_ files_ }`.
 * - `personas` (`guids: string[]`): name, portrait, profile and their relationships (the Group Role).
 */
export interface RecordingQueries {
  steps: string;
  scenario: string;
  relationships: string;
  resources: string;
  personas: string;
}

/** The `key` each query carries in the repository (on its `IS` edge to ❓Repository Query). */
export const RECORDING_QUERY_KEYS: Readonly<RecordingQueries> = {
  steps: 'recording-steps',
  scenario: 'recording-scenario',
  relationships: 'recording-relationships',
  resources: 'recording-resources',
  personas: 'recording-personas',
};

/** Runs a published query by its guid (`RepositoryResourcesService.run`) and returns its `data`. */
export type RunPublished = (queryGuid: string, variables: Record<string, unknown>) => Promise<unknown>;

/** A resource as ❓Resources by guid reads it. */
export interface ResourceRow {
  guid: string;
  line?: string | null;
  description?: string | null;
  image_?: { fullSizePublicUrl?: string | null } | null;
  files_?: { name?: string | null; mimeType?: string | null }[] | null;
}

/** A relationship as ❓Relationships by owner reads it. */
export interface RelationshipRow {
  ownerRef?: string | null;
  predicate?: string | null;
  resourceRef?: string | null;
  parameterOverrides?: { parameterRef?: string | null; value?: unknown }[] | null;
}

/** The rows of a list in a query's `data` (`uxmData.<list>`); none when it is missing. */
export function rowsOf<T>(data: unknown, list: string): T[] {
  const rows = (data as { uxmData?: Record<string, unknown> } | null)?.uxmData?.[list];
  return Array.isArray(rows) ? (rows as T[]) : [];
}

/** Reads resources by guid with the `resources` query, once each; nothing for no guids. */
export async function readResources(run: RunPublished, queryGuid: string, guids: Iterable<string>): Promise<ResourceRow[]> {
  const unique = [...new Set([...guids].map((g) => g.trim().toLowerCase()).filter(Boolean))];
  if (!unique.length) return [];
  return rowsOf<ResourceRow>(await run(queryGuid, { guids: unique }), 'resources');
}

/** A resource's file, if it has one: its public image URL and the file's MIME type. */
export function shownFileOf(resource: ResourceRow | undefined): { url: string; mimeType: string; name: string } | null {
  const file = resource?.files_?.find((f) => f?.name?.trim() || f?.mimeType?.trim());
  if (!resource || !file) return null;
  return {
    url: resource.image_?.fullSizePublicUrl?.trim() ?? '',
    mimeType: file.mimeType?.trim().toLowerCase() ?? '',
    name: file.name?.trim() ?? '',
  };
}
