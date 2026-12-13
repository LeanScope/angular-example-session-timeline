import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { LeanScopeLaunch } from './leanscope-launch.service';

/**
 * Lets a signed-in user through and sends everyone else to `/login?returnUrl=…`.
 *
 * An app LeanScope opened with `?sessionToken=…` passes without a login: it then follows a
 * session LeanScope created, and that token authorizes the session's routes. `LeanScopeLaunch`
 * keeps the token once it has left the address bar.
 */
export const authGuard: CanActivateFn = (route, state) => {
  if (
    inject(LeanScopeAuthService).signedIn() ||
    inject(LeanScopeLaunch).sessionToken() ||
    route.queryParamMap.get('sessionToken')?.trim()
  ) {
    return true;
  }
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/**
 * For `/:repositoryId/:appGuid`: names the app resource to run (see `LeanScopeLaunch.select`),
 * then asks for a login like `authGuard`. An app LeanScope opened keeps the session it came with.
 */
export const appGuard: CanActivateFn = (route, state) => {
  const launch = inject(LeanScopeLaunch);
  const repositoryId = route.paramMap.get('repositoryId') ?? '';
  const appGuid = route.paramMap.get('appGuid') ?? '';
  if (!/^\d+$/.test(repositoryId) || !appGuid.trim()) return inject(Router).createUrlTree(['/']);
  launch.select(repositoryId, appGuid);
  return authGuard(route, state);
};
