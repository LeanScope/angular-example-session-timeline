import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LEANSCOPE_FETCH, LeanScopeLaunch, provideLeanScope } from '@leanscope/app-kit-angular';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { APP_ENV, EMPTY_APP_ENV } from './features/app-env';

/** Opens the app at `query`, as LeanScope does: the token is captured before the first navigation. */
async function open(query: string, { signedIn = false, answer = {} as object } = {}) {
  if (signedIn) {
    const login = { email: 'a@b.de', accessToken: 'jwt', expiresAt: Date.now() + 3_600_000 };
    sessionStorage.setItem('leanscope.auth', JSON.stringify(login));
  }
  const fetch = vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideLeanScope({
        agentServerUrl: 'https://agents.example',
        choreoScenarioGuid: '',
        repositoryId: '',
        locale: 'de',
        loginRequired: environment.leanscope.loginRequired,
      }),
      { provide: LEANSCOPE_FETCH, useValue: fetch },
      { provide: APP_ENV, useValue: EMPTY_APP_ENV },
    ],
  });
  let href = `https://app.example/${query}`;
  const history = { state: null, replaceState: (_: unknown, __: string, url?: string | URL | null) => (href = `${url}`) };
  await TestBed.inject(LeanScopeLaunch).capture({ href }, history);
  const harness = await RouterTestingHarness.create(new URL(href, 'https://app.example').search || '/');
  return { page: harness.fixture.nativeElement as HTMLElement, fetch };
}

describe('the entry variants', () => {
  const APP = '?repo=7&app=an-app&choreo=entry';
  afterEach(() => sessionStorage.clear());

  it('token: shows the page that joins a session, not the session of the launch', async () => {
    const { page, fetch } = await open(`${APP}&variant=token&sessionToken=launched`, { signedIn: true });
    expect(page.querySelector('ls-session-connect-page h1')?.textContent).toBe('Mit laufender Session verbinden');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('login: asks for the login, also with a session token on the address', async () => {
    const { page, fetch } = await open(`${APP}&variant=login&sessionToken=launched`);
    expect(page.querySelector('app-login-page')).not.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('token: asks for the login first, and comes back to the page', async () => {
    const { page } = await open(`${APP}&variant=token`);
    expect(page.querySelector('app-login-page')).not.toBeNull();
    expect(TestBed.inject(Router).url).toContain(encodeURIComponent('variant=token'));
  });
});

describe('a session token on the address', () => {
  afterEach(() => sessionStorage.clear());

  it('waits for the login, off the address', async () => {
    const { page } = await open('?repo=7&app=an-app&sessionToken=secret');
    expect(page.querySelector('app-login-page')).not.toBeNull();
    expect(TestBed.inject(Router).url).not.toContain('secret');
    expect(TestBed.inject(LeanScopeLaunch).sessionToken()).toBe('secret');
  });
});

describe('the app opened directly', () => {
  afterEach(() => sessionStorage.clear());
  const app = (_guid: string, uiBaseUrl: string) => ({ _guid, title: _guid, repositoryId: 7, repositoryName: 'Repo', uiBaseUrl });
  const answer = { apps: [app('here', document.baseURI), app('elsewhere', 'https://other.example/')] };

  it('lists the apps that open at its address', async () => {
    const { page } = await open('', { signedIn: true, answer });
    expect(TestBed.inject(Router).url).toBe('/?variant=apps');
    await vi.waitFor(() =>
      expect([...page.querySelectorAll('ls-apps-page .tile .title')].map((t) => t.textContent)).toEqual(['here']),
    );
    expect(page.querySelector('.connect') !== null).toBe(false);
  });

  it('asks for the login first', async () => {
    const { page } = await open('');
    expect(page.querySelector('app-login-page')).not.toBeNull();
  });
});
