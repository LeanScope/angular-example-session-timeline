import { TestBed } from '@angular/core/testing';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH, type LeanScopeConfig } from '../../leanscope/leanscope.config';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { LeanScopeLaunch } from '../../leanscope/leanscope-launch.service';
import { RepositoryResourcesService } from '../../leanscope/repository-resources.service';
import { RECORDING_QUERY_KEYS } from './model/recording-queries';
import { loadRecording, type RecordingStepRow } from './model/repository-recording';
import { RELEASED_QUERY_KEY, releasedFromQuery } from './model/released-recordings';
import { RecordingPicker } from './ui/recording-picker';

/**
 * The recordings app's working path as of 0.16.0 (contract 0.191.0), end to end, before the
 * 0.200.0 hub contract changes it (tasks/todo-hub-app-contract-0200.md, step 0):
 *
 *   LeanScope opens the app with `?sessionToken=` → the released recordings come from the
 *   published query `released-recordings` (0.200.0; was the session's `inventory` frame) → the
 *   picker lists them → a picked recording loads through the `recording-*`
 *   queries, found by key and run on the session token, never with a login.
 *
 * When the contract changes a part of this on purpose, change that part here with it.
 */

const SERVER = 'https://agents.example';
const SESSION = `${SERVER}/api/v1/sessions/launched`;
const MAREN = 'f3cc44e7-44c6-42cf-b83b-c18e5df291fe';
const ERNST = 'f8f2f40a-a7b0-4aa3-96fb-e6809c63c62e';
const RECORDING = 'rec-1';
const STIMULUS = '8af35d01-8ab3-441d-8b51-e54b84006283';

const config: LeanScopeConfig = {
  agentServerUrl: SERVER,
  choreoScenarioGuid: '',
  repositoryId: '',
  supabaseUrl: 'https://login.example',
  supabaseAnonKey: 'anon',
};

/** The guid of each recording query, as the choreo links it under its key. */
const QUERY_GUID: Record<string, string> = Object.fromEntries(
  [...Object.values(RECORDING_QUERY_KEYS), RELEASED_QUERY_KEY].map((key) => [key, `guid-${key}`]),
);
const KEY_OF = Object.fromEntries(Object.entries(QUERY_GUID).map(([key, guid]) => [guid, key]));

/** A recording of three turns, Ernst moderating. */
const STEPS: RecordingStepRow[] = [
  [ERNST, 'Willkommen zur Runde.'],
  [MAREN, 'Mir fällt zuerst das Logo auf.'],
  [ERNST, 'Danke, weiter zum nächsten Bild.'],
].map(([actor, line], i, all) => ({
  guid: `step-${i}`,
  title: actor === ERNST ? 'Ernst' : 'Maren',
  line,
  actorSymbolRef: actor,
  listIndex: i,
  predecessorRefs: i ? [`step-${i - 1}`] : [],
  successorRefs: i < all.length - 1 ? [`step-${i + 1}`] : [],
  activeSuccessorRef: i < all.length - 1 ? `step-${i + 1}` : null,
  duration: { time: { hour: 0, minute: 0, second: 4 } },
}));

/** The data each recording query answers, by key. */
const ANSWERS: Record<string, (variables: Record<string, unknown>) => unknown> = {
  // The server fills the query's variable from the hub's Inventory; the app sends nothing.
  'released-recordings': () => ({
    uxmData: {
      scenarios: [
        { _guid: RECORDING, title: 'Runde 1 · Session', startTime: { year: 2026, month: 12, day: 1, time: { hour: 14, minute: 22, second: 50 } } },
      ],
    },
  }),
  'recording-steps': () => ({ uxmData: { scenarioSteps: STEPS } }),
  'recording-scenario': () => ({ uxmData: { scenarios: [{ guid: RECORDING, title: 'Runde 1 · Session' }] } }),
  // The second turn shows a stimulus.
  'recording-relationships': () => ({
    uxmData: { resourceRelationships: [{ ownerRef: 'step-1', predicate: 'REFERENCES', resourceRef: STIMULUS }] },
  }),
  'recording-personas': () => ({
    uxmData: { personas: [{ guid: ERNST, name: 'Ernst' }, { guid: MAREN, name: 'Maren' }] },
  }),
  'recording-resources': (v) => ({
    uxmData: {
      resources: (v['guids'] as string[]).includes(STIMULUS)
        ? [
            {
              guid: STIMULUS,
              line: 'Stimulus material: Logo.png',
              image_: { fullSizePublicUrl: 'https://media.example/logo.png' },
              files_: [{ name: 'Logo.png', mimeType: 'image/png' }],
            },
          ]
        : [],
    },
  }),
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

function setup() {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === `${SESSION}/config`) {
      return json({ choreoScenarioGuid: 'entry-1', choreoRepositoryId: 2449, app: { _guid: 'app-1', title: 'Aufnahmen' } });
    }
    if (url === `${SESSION}/choreo/resources`) {
      return json({
        resources: Object.entries(QUERY_GUID).map(([key, guid]) => ({ guid, name: `❓${key}`, key, types: ['Query'] })),
      });
    }
    const query = url.match(/^.*\/queries\/([^/?]+)$/)?.[1];
    if (query && url.startsWith(`${SESSION}/queries/`) && KEY_OF[query]) {
      const { variables } = JSON.parse(String(init?.body)) as { variables: Record<string, unknown> };
      return json({ data: ANSWERS[KEY_OF[query]](variables) });
    }
    return new Response('not found', { status: 404 });
  });
  TestBed.configureTestingModule({
    providers: [
      { provide: LEANSCOPE_CONFIG, useValue: config },
      { provide: LEANSCOPE_FETCH, useValue: fetchFn },
      // Opened by LeanScope: nobody is signed in.
      { provide: LeanScopeAuthService, useValue: { signedIn: () => false, bearer: async () => '' } },
    ],
  });
  return { calls, launch: TestBed.inject(LeanScopeLaunch) };
}

describe('the recordings app, launched from LeanScope (0.16.0 behaviour)', () => {
  afterEach(() => sessionStorage.clear());

  it('lists the released recordings and loads the one picked, all on the session token', async () => {
    const { calls, launch } = setup();
    const history = { state: null, replaceState: vi.fn() };

    // 1. LeanScope opens the app's address with a token: it leaves the address bar, the config
    //    is read. (0.200.0: `?repo&app&choreo` replaced the path `/<name>/<repo>/<app guid>`.)
    await launch.capture({ href: 'https://apps.example/?repo=2449&app=recordings&sessionToken=launched' }, history);
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/?repo=2449&app=recordings');
    expect(launch.sessionUrl()).toBe(SESSION);
    expect(launch.repositoryId()).toBe('2449');
    expect(launch.app()?._guid).toBe('app-1');

    // 2. The released recordings, from the published query `released-recordings`, run with `{}`.
    const resources = TestBed.inject(RepositoryResourcesService);
    const { released } = await resources.guidsOf({ released: RELEASED_QUERY_KEY });
    const recordings = releasedFromQuery(await resources.run(released, {}));
    expect(recordings).toEqual([{ guid: RECORDING, title: 'Runde 1 · Session', start: '2026-12-01T14:22:50.000Z' }]);
    const listing = calls.find((c) => c.url === `${SESSION}/queries/${released}`);
    expect(JSON.parse(String(listing?.init?.body))).toEqual({ variables: {} });

    // 3. The picker lists them.
    const picker = TestBed.createComponent(RecordingPicker);
    picker.componentRef.setInput('recordings', recordings);
    await picker.whenStable();
    const buttons = [...(picker.nativeElement as HTMLElement).querySelectorAll('li button')];
    expect(buttons[0].querySelector('.entry > span')?.textContent?.trim()).toBe('Runde 1 · Session');
    expect(buttons[0].querySelector('time')?.getAttribute('datetime')).toBe('2026-12-01T14:22:50.000Z');
    let picked: string | undefined;
    picker.componentInstance.picked.subscribe((guid) => (picked = guid));
    (buttons[0] as HTMLButtonElement).click();
    expect(picked).toBe(RECORDING);

    // 4. The picked recording loads through the `recording-*` queries, found by key.
    const queries = await resources.guidsOf(RECORDING_QUERY_KEYS);
    const recording = await loadRecording(picked!, (q, v) => resources.run(q, v), queries);
    expect(recording.transcript.clips.map((c) => c.text)).toEqual(STEPS.map((s) => s.line));
    expect(recording.moderator.name).toBe('Ernst');
    expect(recording.files.map((f) => [f.url, f.start, f.end])).toEqual([['https://media.example/logo.png', 4, 8]]);

    // Every read went through the session's routes, none with a login.
    const reads = calls.filter((c) => c.url.includes('/queries/'));
    expect(new Set(reads.map((c) => KEY_OF[c.url.split('/').at(-1)!]))).toEqual(
      new Set([...Object.values(RECORDING_QUERY_KEYS), RELEASED_QUERY_KEY]),
    );
    for (const call of calls) {
      expect(call.url.startsWith(`${SESSION}/`)).toBe(true);
      expect(call.init?.headers ?? {}).not.toHaveProperty('Authorization');
    }
  });
});
