import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  LEANSCOPE_FETCH,
  LEANSCOPE_FRAMED,
  LeanScopeLaunch,
  provideLeanScope,
  type ChoreoStackFrame,
} from '@leanscope/app-kit-angular';
import { ShellContext } from '@leanscope/app-kit-angular/ui';
import { APP_ENV, EMPTY_APP_ENV } from '../app-env';
import { DiscussionPage } from './discussion-page';
import { PersonaDetail } from './detail/persona-detail';
import { PanelroomPreview } from './preview/panelroom-preview';
import { DiscussionService } from './state/discussion.service';
import { DiscussionUiState } from './state/discussion-ui.state';
import { MultitrackTimeline } from './timeline/multitrack-timeline';

/** The page without what draws the discussion, which needs a real layout. */
async function open({ demo = false, query = '', framed = false } = {}) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideLeanScope({ agentServerUrl: 'https://agents.example', choreoScenarioGuid: '', repositoryId: '', locale: 'de' }),
      // The session never answers: it is on its way.
      { provide: LEANSCOPE_FETCH, useValue: () => new Promise<Response>(() => undefined) },
      { provide: LEANSCOPE_FRAMED, useValue: framed },
      { provide: APP_ENV, useValue: EMPTY_APP_ENV },
    ],
  });
  TestBed.overrideComponent(DiscussionPage, {
    remove: { imports: [MultitrackTimeline, PanelroomPreview, PersonaDetail] },
    add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
  });
  void TestBed.inject(LeanScopeLaunch).capture(
    { href: `https://app.example/${query}` },
    { state: null, replaceState: () => undefined },
  );
  const fixture = TestBed.createComponent(DiscussionPage);
  if (demo) fixture.componentRef.setInput('demo', '');
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const tabs = () => [...el.querySelectorAll<HTMLButtonElement>('nav button')];
  const hidden = (toggle: string) => el.querySelector<HTMLElement>(toggle)!.style.visibility === 'hidden';
  return { fixture, el, tabs, hidden, ui: fixture.debugElement.injector.get(DiscussionUiState) };
}

describe('DiscussionPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it.each([
    ['launched for an app', '?repo=7&app=an-app&sessionToken=t'],
    ['joined by its token', '?sessionToken=t'],
  ])('shows no tabs while the session starts: %s', async (_, query) => {
    const { el } = await open({ query });
    expect(el.querySelector('nav')).toBeNull();
  });

  it('shows them once a session joined by its token said where it is', async () => {
    const { fixture, tabs } = await open({ query: '?sessionToken=t' });
    const session = fixture.debugElement.injector.get(DiscussionService).session;
    const stack = (session as unknown as { _choreoStack: ReturnType<typeof signal<readonly ChoreoStackFrame[]>> })._choreoStack;
    stack.set([{ scenarioGuid: 'g', scenarioCustomId: 'main' }]);
    await fixture.whenStable();
    expect(tabs().map((t) => t.textContent!.trim())).toEqual(['Diskussion', 'Fragen']);
  });

  it('keeps the guide in both tabs, as it was, and hides the other toggles in "Fragen"', async () => {
    const { fixture, el, tabs, hidden, ui } = await open({ demo: true });
    const sidebar = el.querySelector('#guide-sidebar app-question-sidebar');
    const stage = el.querySelector('.stage')!;
    ui.detailOpen.set(true);
    await fixture.whenStable();
    expect(hidden('.sidebar-toggle')).toBe(false);
    expect(hidden('.detail-toggle')).toBe(false);

    tabs()[1].click();
    await fixture.whenStable();
    expect(tabs()[1].getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('#guide-sidebar app-question-sidebar')).toBe(sidebar);
    expect(el.querySelector('.stage')).toBe(stage);
    expect(stage.classList.contains('away')).toBe(true);
    expect(el.querySelector('#persona-sidebar')!.hasAttribute('inert')).toBe(true);
    expect([hidden('.sidebar-toggle'), hidden('.preview-toggle'), hidden('.detail-toggle')]).toEqual([false, true, true]);

    ui.sidebarOpen.set(false);
    tabs()[0].click();
    await fixture.whenStable();
    expect(stage.classList.contains('away')).toBe(false);
    expect(ui.sidebarOpen()).toBe(false);
    expect(el.querySelector('#persona-sidebar')!.hasAttribute('inert')).toBe(false);
  });

  it('goes back to the discussion on "Home", and leaves the shell nothing behind', async () => {
    const { fixture, tabs } = await open({ demo: true });
    const shell = TestBed.inject(ShellContext);
    tabs()[1].click();
    await fixture.whenStable();
    shell.home()!();
    await fixture.whenStable();
    expect(tabs()[0].getAttribute('aria-current')).toBe('page');
    fixture.destroy();
    expect(shell.home()).toBeNull();
  });

  it('gives the shell a light about its own session; embedded, the light is in the bar', async () => {
    const { fixture, el } = await open({ demo: true });
    const status = TestBed.inject(ShellContext).status()!;
    expect(status.session).toBe(fixture.debugElement.injector.get(DiscussionService).session);
    expect(status.appName).toBe('Gruppendiskussion');
    expect(el.querySelector('ls-session-light')).toBeNull();
    TestBed.resetTestingModule();
    const framed = await open({ demo: true, framed: true });
    expect(framed.el.querySelector('ls-section-bar .end')!.lastElementChild!.localName).toBe('ls-session-light');
  });
});
