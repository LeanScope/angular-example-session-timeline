import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LEANSCOPE_FETCH, LeanScopeLaunch, provideLeanScope } from '@leanscope/app-kit-angular';
import { routes } from './app.routes';
import { APP_ENV, EMPTY_APP_ENV } from './features/app-env';

/** Opens the app at `query`, as LeanScope does: the token is captured before the first navigation. */
async function open(query: string) {
  const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideLeanScope({ agentServerUrl: 'https://agents.example', choreoScenarioGuid: '', repositoryId: '', locale: 'de' }),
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
    const { page, fetch } = await open(`${APP}&variant=token&sessionToken=launched`);
    expect(page.querySelector('ls-session-connect-page h1')?.textContent).toBe('Mit laufender Session verbinden');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('login: asks for the login, also with a session token on the address', async () => {
    const { page, fetch } = await open(`${APP}&variant=login&sessionToken=launched`);
    expect(page.querySelector('app-login-page')).not.toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('the login page leads to the page that joins a session', async () => {
    const { page } = await open('?variant=login&repo=7&app=an-app');
    expect(page.querySelector('.connect a')?.getAttribute('href')).toBe('/?variant=token');
  });
});
