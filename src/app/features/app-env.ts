import { InjectionToken } from '@angular/core';

/** App settings from `.env` that are not part of the generic LeanScope client. */
export interface AppEnv {
  /**
   * The app's name (APP_NAME): the path it is deployed under (`/<name>/`) and the `name` of the
   * app resources it runs (Custom Agentic Session Apps, see docs/apps-contract.md).
   * Empty means `group-discussion`.
   */
  name: string;
  /** Brand pack id under public/brands/ (APP_BRAND). Empty means `default`. */
  brand: string;
  /** `_guid` of the "📥 Studienunterlagen einlesen" choreo (APP_INGEST_CHOREO_GUID). */
  ingestChoreoGuid: string;
  /** `_guid` of the published ❓ query "Studie der Choreo" (APP_STUDY_QUERY_GUID). */
  studyQueryGuid: string;
  /** `_guid` of the player choreo that speaks a transcript (APP_PLAYER_CHOREO_GUID). */
  playerChoreoGuid: string;
  /** `_guid` of the analysis choreo that answers questions about the study (APP_ANALYSIS_CHOREO_GUID). */
  analysisChoreoGuid: string;
  /**
   * `_guid`s of the published ❓queries a recording is read with (APP_RECORDING_*_QUERY_GUID):
   * the members of the query bundle the entry choreo links. See `RecordingQueries`.
   */
  recordingQueries: {
    steps: string;
    scenario: string;
    relationships: string;
    resources: string;
    personas: string;
  };
  /** The demo `npm run demo <name>` was started for (APP_DEMO): shown when no `?demo` is given. */
  demo: string;
}

export const EMPTY_APP_ENV: AppEnv = {
  name: '',
  brand: '',
  ingestChoreoGuid: '',
  studyQueryGuid: '',
  playerChoreoGuid: '',
  analysisChoreoGuid: '',
  recordingQueries: { steps: '', scenario: '', relationships: '', resources: '', personas: '' },
  demo: '',
};

/** The app name when APP_NAME is not set. */
export const DEFAULT_APP_NAME = 'group-discussion';

/** APP_NAME, else `group-discussion`. */
export function appNameOf(env: AppEnv): string {
  return env.name.trim().toLowerCase() || DEFAULT_APP_NAME;
}

export const APP_ENV = new InjectionToken<AppEnv>('APP_ENV', {
  providedIn: 'root',
  factory: () => EMPTY_APP_ENV,
});

/** What the MVP still needs from `.env`, as hints. Empty when ready. */
export function missingAppEnv(env: AppEnv): string[] {
  const missing: string[] = [];
  if (!env.ingestChoreoGuid.trim()) missing.push('APP_INGEST_CHOREO_GUID in .env');
  if (!env.studyQueryGuid.trim()) missing.push('APP_STUDY_QUERY_GUID in .env');
  return missing;
}
