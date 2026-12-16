import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { LEANSCOPE_CONFIG } from '../../leanscope/leanscope.config';
import { LeanScopeLaunch } from '../../leanscope/leanscope-launch.service';
import { APP_ENV } from '../app-env';
import { demoOrAuthGuard } from '../discussion/demo';

/**
 * The start page `/`. It shows the discussion when there is something to show without picking an
 * app:
 * - an app address (`?repo=…&app=…`, see app-address.ts): that app resource's session,
 * - a session LeanScope opened the app for (`?sessionToken=`),
 * - a demo (`?demo`, APP_DEMO) or a repository recording (`?recording=`),
 * - a build-time choreo or repository (LEANSCOPE_CHOREO_SCENARIO_GUID, LEANSCOPE_REPOSITORY_ID:
 *   local development, or a deployment for one repository).
 *
 * Otherwise (a deployed app opened directly) it goes to `/apps`, the picker of the app
 * resources the user reaches.
 */
export const entryGuard: CanActivateFn = (route, state) => {
  const launch = inject(LeanScopeLaunch);
  const params = route.queryParamMap;
  // The address may have changed inside the app (e.g. a tile on `/apps`): a token for another
  // app is forgotten then.
  launch.locate(new URL(state.url, 'http://app.local').search);
  const direct =
    !!launch.address() ||
    !!launch.sessionToken() ||
    !!params.get('sessionToken')?.trim() ||
    params.has('demo') ||
    !!params.get('recording')?.trim() ||
    !!inject(APP_ENV).demo.trim() ||
    builtFor(inject(LEANSCOPE_CONFIG));
  return direct ? demoOrAuthGuard(route, state) : inject(Router).createUrlTree(['/apps']);
};

function builtFor(config: { choreoScenarioGuid?: string; repositoryId?: string }): boolean {
  return !!config.choreoScenarioGuid?.trim() || !!config.repositoryId?.trim();
}
