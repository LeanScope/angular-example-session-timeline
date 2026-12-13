import { TestBed } from '@angular/core/testing';
import {
  Router,
  UrlTree,
  convertToParamMap,
  provideRouter,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';
import { appGuard } from '../../leanscope/auth.guard';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from '../../leanscope/leanscope.config';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { LeanScopeLaunch } from '../../leanscope/leanscope-launch.service';
import { LeanScopeAppsService } from '../../leanscope/leanscope-apps.service';
import { APP_ENV, EMPTY_APP_ENV } from '../app-env';
import { entryGuard } from './entry.guard';
import { LaunchPage } from './launch-page';

function configure(opts: { signedIn?: boolean; choreo?: string; repository?: string; apps?: unknown[] } = {}) {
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
      { provide: LeanScopeAppsService, useValue: { list: vi.fn(async () => opts.apps ?? []) } },
    ],
  });
}

const routeOf = (query: Record<string, string> = {}, params: Record<string, string> = {}) =>
  ({ queryParamMap: convertToParamMap(query), paramMap: convertToParamMap(params) }) as ActivatedRouteSnapshot;
const state = { url: '/' } as RouterStateSnapshot;
const target = (result: unknown) =>
  result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;

describe('entryGuard', () => {
  it('sends a deployed app opened directly to the app picker', () => {
    configure({ signedIn: true });
    expect(target(TestBed.runInInjectionContext(() => entryGuard(routeOf(), state)))).toBe('/apps');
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

describe('appGuard', () => {
  it('names the picked app resource and asks for a login', () => {
    configure();
    const result = TestBed.runInInjectionContext(() =>
      appGuard(routeOf({}, { repositoryId: '7', appGuid: 'app-1' }), { url: '/7/app-1' } as RouterStateSnapshot),
    );
    expect(target(result)).toBe('/login?returnUrl=%2F7%2Fapp-1');
    expect(TestBed.inject(LeanScopeLaunch).app()).toEqual({ _guid: 'app-1' });
    expect(TestBed.inject(LeanScopeLaunch).repositoryId()).toBe('7');
  });

  it('turns away a repository id that is no number', () => {
    configure({ signedIn: true });
    const result = TestBed.runInInjectionContext(() =>
      appGuard(routeOf({}, { repositoryId: 'apps', appGuid: 'x' }), state),
    );
    expect(target(result)).toBe('/');
  });
});

describe('LaunchPage', () => {
  const app = (guid: string, repositoryId: number, repositoryName: string) => ({
    _guid: guid,
    name: 'group-discussion',
    title: `App ${guid}`,
    repositoryId,
    repositoryName,
  });

  it('shows the app resources by repository', async () => {
    configure({ signedIn: true, apps: [app('a', 3, 'Agentur'), app('b', 7, 'Stadtwerke'), app('c', 7, 'Stadtwerke')] });
    const fixture = TestBed.createComponent(LaunchPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent?.trim())).toEqual(['Agentur', 'Stadtwerke']);
    expect(el.querySelectorAll('.tile').length).toBe(3);
  });

  it('opens the only app resource right away', async () => {
    configure({ signedIn: true, apps: [app('only', 7, 'Stadtwerke')] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LaunchPage);
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/', '7', 'only']);
  });
});
