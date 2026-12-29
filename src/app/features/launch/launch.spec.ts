import { TestBed } from '@angular/core/testing';
import {
  Router,
  UrlTree,
  convertToParamMap,
  provideRouter,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from '@leanscope/app-kit-angular';
import { LeanScopeAuthService } from '@leanscope/app-kit-angular';
import { LeanScopeLaunch } from '@leanscope/app-kit-angular';
import { APP_ENV, EMPTY_APP_ENV } from '../app-env';
import { entryGuard } from './entry.guard';

function configure(opts: { signedIn?: boolean; choreo?: string; repository?: string } = {}) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: APP_ENV, useValue: EMPTY_APP_ENV },
      {
        provide: LEANSCOPE_CONFIG,
        useValue: { agentServerUrl: 'https://agents.example', choreoScenarioGuid: opts.choreo ?? '', repositoryId: opts.repository ?? '' },
      },
      { provide: LEANSCOPE_FETCH, useValue: vi.fn() },
      { provide: LeanScopeAuthService, useValue: { signedIn: () => !!opts.signedIn, email: () => 'me@example' } },
    ],
  });
}

const routeOf = (query: Record<string, string> = {}, params: Record<string, string> = {}) =>
  ({ queryParamMap: convertToParamMap(query), paramMap: convertToParamMap(params) }) as ActivatedRouteSnapshot;
const state = { url: '/' } as RouterStateSnapshot;
const target = (result: unknown) =>
  result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;

describe('entryGuard', () => {
  it('sends an app opened directly to the apps that open at its address', () => {
    configure({ signedIn: true });
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(), state)))).toBe('/?variant=apps');
  });

  it('keeps the support mode on the way there', () => {
    configure({ signedIn: true });
    const dev = { url: '/?supportMode=dev' } as RouterStateSnapshot;
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(), dev)))).toBe('/?variant=apps&supportMode=dev');
  });

  it('keeps the start page for a demo and for a build-time choreo or repository', () => {
    configure();
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf({ demo: '' }), state)))).toBe(true);
    configure({ signedIn: true, choreo: 'dev-choreo' });
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(), state)))).toBe(true);
    configure({ signedIn: true, repository: '42' });
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(), state)))).toBe(true);
  });
});

describe('entryGuard with an app address', () => {
  const at = (url: string) => ({ url }) as RouterStateSnapshot;
  const query = (url: string) => Object.fromEntries(new URL(url, 'http://x').searchParams);

  it('runs the app the URL names, and asks for a login keeping the address', () => {
    configure();
    const url = '/?repo=2449&app=reviews&choreo=play-recording';
    const result = TestBed.runInInjectionContext(() => entryGuard(routeOf(query(url)), at(url)));
    expect(target(result)).toBe(`/login?returnUrl=${encodeURIComponent(url)}`);
    const launch = TestBed.inject(LeanScopeLaunch);
    expect(launch.address()).toEqual({ repositoryId: 2449, app: 'reviews', choreo: 'play-recording' });
    expect(launch.app()).toEqual({ ref: 'reviews' });
    expect(launch.repositoryId()).toBe('2449');
  });

  it('lets a signed-in user in', () => {
    configure({ signedIn: true });
    const url = '/?repo=2449&app=reviews';
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(query(url)), at(url))))).toBe(true);
  });

  it('sends an address without a repository number to the apps that open here', () => {
    configure({ signedIn: true });
    const url = '/?repo=apps&app=x';
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(query(url)), at(url))))).toBe('/?variant=apps');
    expect(TestBed.inject(LeanScopeLaunch).address()).toBeNull();
  });
});
