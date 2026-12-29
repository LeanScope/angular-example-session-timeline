import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { LEANSCOPE_CONFIG } from '@leanscope/app-kit-angular';
import { LeanScopeLaunch, supportModeOf, supportModeParams } from '@leanscope/app-kit-angular';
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
 * Otherwise (the app opened directly) it goes to `/?variant=apps`: the app resources that open at
 * this app's address, to start one. The address then names the app, which the page needs for its
 * whole state. Apps are normally opened from LeanScope.
 */
export const entryGuard: CanActivateFn = (route, state) => {
  const launch = inject(LeanScopeLaunch);
  const params = route.queryParamMap;
  // The address may have changed inside the app (e.g. a tile on `/apps`): a token for another
  // app is forgotten then.
  const search = new URL(state.url, 'http://app.local').search;
  launch.locate(search);
  const direct =
    !!launch.address() ||
    !!launch.sessionToken() ||
    !!params.get('sessionToken')?.trim() ||
    params.has('demo') ||
    !!params.get('recording')?.trim() ||
    !!inject(APP_ENV).demo.trim() ||
    builtFor(inject(LEANSCOPE_CONFIG));
  return direct
    ? demoOrAuthGuard(route, state)
    : inject(Router).createUrlTree(['/'], { queryParams: { variant: 'apps', ...supportModeParams(supportModeOf(search)) } });
};

function builtFor(config: { choreoScenarioGuid?: string; repositoryId?: string }): boolean {
  return !!config.choreoScenarioGuid?.trim() || !!config.repositoryId?.trim();
}
