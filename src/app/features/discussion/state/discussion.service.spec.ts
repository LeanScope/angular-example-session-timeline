import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH, type LeanScopeConfig } from '../../../leanscope/leanscope.config';
import { LeanScopeAuthService } from '../../../leanscope/leanscope-auth.service';
import { LeanScopeLaunch } from '../../../leanscope/leanscope-launch.service';
import { DiscussionService } from './discussion.service';
import { StudyStore } from './study.store';

const SERVER = 'https://agents.example';
const CONTROLLER = `${SERVER}/api/v1/sessions/tok`;

const config: LeanScopeConfig = {
  agentServerUrl: SERVER,
  choreoScenarioGuid: 'entry-1',
  locale: 'de',
  repositoryId: '7',
  supabaseUrl: 'https://login.example',
  supabaseAnonKey: 'anon',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A signed-in user and an agent server that creates one session per POST and keeps its events open. */
function setup(createStatus = 200) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let created = 0;
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === 'POST' && url === `${SERVER}/api/v1/sessions`) {
      if (createStatus !== 200) return json({ error: { message: 'no' } }, createStatus);
      created += 1;
      return json({ sessionId: `${created}`, sessionScenarioGuid: 's', sessionToken: 'tok', controllerUrl: CONTROLLER, uiUrl: '', markdown: '' });
    }
    if (url === `${CONTROLLER}/history`) return json({ steps: [] });
    if (url === `${CONTROLLER}/events`) return new Response(new ReadableStream(), { status: 200 });
    if (url === `${CONTROLLER}/steps/pending`) return json({ status: 'working' });
    if (method === 'POST' && url === `${CONTROLLER}/start`) return new Response(null, { status: 204 });
    return new Response('not found', { status: 404 });
  });
  TestBed.configureTestingModule({
    providers: [
      DiscussionService,
      { provide: StudyStore, useValue: { participants: signal([]) } },
      { provide: LEANSCOPE_CONFIG, useValue: config },
      { provide: LeanScopeAuthService, useValue: { signedIn: () => true, bearer: async () => 'jwt' } },
      { provide: LEANSCOPE_FETCH, useValue: fetchFn },
    ],
  });
  const service = TestBed.inject(DiscussionService);
  const creates = () => calls.filter((c) => c.method === 'POST' && c.url === `${SERVER}/api/v1/sessions`);
  const starts = () => calls.filter((c) => c.method === 'POST' && c.url === `${CONTROLLER}/start`);
  return { service, creates, starts };
}

describe('DiscussionService.prepare', () => {
  afterEach(() => TestBed.inject(DiscussionService).session.stop());

  it('creates the entry session without opening its start gate', async () => {
    const { service, creates, starts } = setup();
    await service.prepare();

    expect(creates()).toHaveLength(1);
    expect(creates()[0].body).toMatchObject({ choreoScenarioGuid: 'entry-1', choreoRepositoryId: '7', autoStart: false });
    expect(starts()).toHaveLength(0);
    expect(service.prepared()).toBe(true);
    expect(service.session.session()?.controllerUrl).toBe(CONTROLLER);
  });

  it('opens the prepared session on start instead of creating another one', async () => {
    const { service, creates, starts } = setup();
    await service.prepare();
    await service.start();

    expect(creates()).toHaveLength(1);
    expect(starts()).toHaveLength(1);
    expect(service.prepared()).toBe(false);

    // The next start is a fresh discussion again.
    await service.start();
    expect(creates()).toHaveLength(2);
  });

  it('does nothing when a session is already there', async () => {
    const { service, creates } = setup();
    await service.start();
    await service.prepare();
    expect(creates()).toHaveLength(1);
    expect(service.prepared()).toBe(false);
  });

  it('is not prepared when the session cannot be created', async () => {
    const { service } = setup(403);
    await service.prepare();
    expect(service.prepared()).toBe(false);
    expect(service.session.state()).toBe('error');
  });
});

describe('DiscussionService.showRecorded', () => {
  const transcript = { clips: [], duration: 0 } as never;
  const moderator = { guid: 'mod', name: 'Ernst', imageUrl: null };
  afterEach(() => {
    TestBed.inject(DiscussionService).session.stop();
    TestBed.inject(LeanScopeLaunch).forget();
  });

  it('ends a discussion of the page’s own', async () => {
    const { service } = setup();
    await service.prepare();
    service.showRecorded(transcript, moderator);
    expect(service.session.session()).toBeNull();
  });

  it('keeps an app’s session: the recording is what it is about', async () => {
    const { service } = setup();
    await service.prepare();
    TestBed.inject(LeanScopeLaunch).locate('?repo=2449&app=reviews');
    service.showRecorded(transcript, moderator);
    expect(service.session.session()?.controllerUrl).toBe(CONTROLLER);
  });
});
