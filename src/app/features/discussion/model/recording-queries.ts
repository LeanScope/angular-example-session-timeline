/**
 * The published queries a recording is read with: the members of a query bundle that the entry
 * choreo links, so a session may run them (`GET …/choreo/resources` lists them). Each one reads
 * the SESSION repository. Their guids are build settings (APP_RECORDING_*_QUERY_GUID in `.env`,
 * see `AppEnv.recordingQueries`), because they depend on the repository the app runs in.
 *
 * Matched by guid only: a query's name is a label an author may change. The documents live in
 * the resources' `description`; growing what is read is an authoring act there, not a deploy.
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

/** The `.env` name of each query's guid. */
const SETTING: Record<keyof RecordingQueries, string> = {
  steps: 'APP_RECORDING_STEPS_QUERY_GUID',
  scenario: 'APP_RECORDING_SCENARIO_QUERY_GUID',
  relationships: 'APP_RECORDING_RELATIONSHIPS_QUERY_GUID',
  resources: 'APP_RECORDING_RESOURCES_QUERY_GUID',
  personas: 'APP_RECORDING_PERSONAS_QUERY_GUID',
};

/** The `.env` names of the queries that are not configured; empty when all are. */
export function missingRecordingQueries(queries: Partial<RecordingQueries> | null | undefined): string[] {
  return (Object.keys(SETTING) as (keyof RecordingQueries)[])
    .filter((key) => !queries?.[key]?.trim())
    .map((key) => SETTING[key]);
}

/** The configured queries, trimmed; throws naming the missing settings. */
export function requireRecordingQueries(queries: Partial<RecordingQueries> | null | undefined): RecordingQueries {
  const missing = missingRecordingQueries(queries);
  if (missing.length) throw new Error(`Fehlende Einstellung: ${missing.join(', ')} in .env.`);
  const q = queries as RecordingQueries;
  return {
    steps: q.steps.trim(),
    scenario: q.scenario.trim(),
    relationships: q.relationships.trim(),
    resources: q.resources.trim(),
    personas: q.personas.trim(),
  };
}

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
