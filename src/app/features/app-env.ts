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
  /** The demo `npm run demo <name>` was started for (APP_DEMO): shown when no `?demo` is given. */
  demo: string;
}

export const EMPTY_APP_ENV: AppEnv = {
  name: '',
  brand: '',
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
