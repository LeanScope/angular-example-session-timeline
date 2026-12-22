import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { DiscussionService } from './discussion.service';
import { HubViewState, STUCK_TIMEOUT_MS, SWITCH_TIMEOUT_MS, viewOf } from './hub-view';

const HUB: ChoreoStackFrame = { scenarioGuid: 'a62b9d1c', scenarioCustomId: 'main' };
const task = (customId: string): ChoreoStackFrame => ({ scenarioGuid: `guid-${customId}`, scenarioCustomId: customId });

describe('viewOf', () => {
  it('is the running task, by its customId', () => {
    expect(viewOf([HUB, task('pick-recording')])).toBe('browse');
    expect(viewOf([HUB, task('play-recording')])).toBe('play');
    expect(viewOf([HUB, task('comment-recording')])).toBe('comment');
  });

  it('is the hub when the root runs alone, or a task this app does not know', () => {
    expect(viewOf([HUB])).toBe('hub');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(viewOf([HUB, task('somewhere-else')])).toBe('hub');
    expect(viewOf([HUB, { scenarioGuid: 'no-custom-id' }])).toBe('hub');
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('is nothing before the first choreo frame', () => {
    expect(viewOf([])).toBeNull();
  });
});

/** The hub's question; `gated`: play and comment wait for a recording. */
const hubQuestion = (gated: boolean): PendingQuestion => ({
  guid: 'hub-step',
  fieldKeys: ['selectedNeed'],
  required: ['selectedNeed'],
  schema: {
    type: 'object',
    properties: {
      selectedNeed: {
        type: 'string',
        title: 'Was möchtest du tun?',
        oneOf: [
          { const: 'need-browse', title: 'Aufnahme wählen', disabled: false },
          { const: 'need-play', title: 'Abspielen', disabled: gated },
        ],
      },
    },
  },
});
const backQuestion: PendingQuestion = {
  guid: 'play-step',
  fieldKeys: ['back'],
  required: [],
  schema: { type: 'object', properties: { back: { type: 'boolean' } } },
};

describe('HubViewState', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([]);
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const error = signal<string | null>(null);
  const steps = signal<{ actorSymbolRef: string | null; line: string }[]>([]);
  const submit = vi.fn(async (_answer: Record<string, unknown>) => true);
  const state = signal<string>('asking');

  beforeEach(() => {
    vi.useFakeTimers();
    stack.set([]);
    pendingQuestion.set(null);
    error.set(null);
    steps.set([]);
    state.set('asking');
    submit.mockReset().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        HubViewState,
        { provide: DiscussionService, useValue: { session: { choreoStack: stack, pendingQuestion, error, submit, steps, state } } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('follows the stack', () => {
    const hub = TestBed.inject(HubViewState);
    expect(hub.view()).toBeNull();
    stack.set([HUB, task('pick-recording')]);
    expect(hub.view()).toBe('browse');
    stack.set([HUB]);
    expect(hub.view()).toBe('hub');
  });

  it('shows a switch at once, until the next choreo frame says what runs', () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    hub.expect('play');
    expect(hub.view()).toBe('play');
    expect(hub.switching()).toBe(true);

    stack.set([HUB, task('play-recording')]);
    expect(hub.view()).toBe('play');
    expect(hub.switching()).toBe(false);

    // The frame decides, also when it says something else (a resumed task, a refused pick).
    hub.expect('comment');
    stack.set([HUB]);
    expect(hub.view()).toBe('hub');
  });

  it('gives a switch up when no frame confirms it', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    hub.expect('comment');
    vi.advanceTimersByTime(SWITCH_TIMEOUT_MS - 1);
    expect(hub.view()).toBe('comment');
    vi.advanceTimersByTime(1);
    expect(hub.view()).toBe('hub');
    info.mockRestore();
  });

  it('answers the hub with the picked option and shows its task at once', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(false));
    const play = hub.choice()!.options[1];

    expect(await hub.choose(play)).toBe(true);
    expect(submit).toHaveBeenCalledWith({ selectedNeed: 'need-play' });
    expect(hub.view()).toBe('play');
    expect(hub.switching()).toBe(true);
  });

  it('answers the browse task with the recording picked, and only while it asks for one', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('pick-recording')]);
    expect(hub.recordingAsked()).toBeUndefined();
    expect(await hub.pickRecording('rec-1')).toBe(false);

    pendingQuestion.set({
      guid: 'browse-step',
      fieldKeys: ['selectedRecording'],
      required: ['selectedRecording'],
      schema: { type: 'object', properties: { selectedRecording: { type: 'string' } } },
      prefill: { selectedRecording: 'rec-0' },
    });
    expect(hub.recordingAsked()).toBe('rec-0');
    expect(await hub.pickRecording('rec-1')).toBe(true);
    expect(submit).toHaveBeenCalledWith({ selectedRecording: 'rec-1' });
  });

  it('knows the session’s recording: picked here, else asked, else kept in its steps', async () => {
    const hub = TestBed.inject(HubViewState);
    expect(hub.pick()).toBeNull();
    steps.set([{ actorSymbolRef: 'human', line: '{"selectedRecording":"rec-kept"}' }]);
    expect(hub.pick()).toBe('rec-kept');

    pendingQuestion.set({
      guid: 'browse-step',
      fieldKeys: ['selectedRecording'],
      required: ['selectedRecording'],
      schema: { type: 'object', properties: { selectedRecording: { type: 'string' } } },
      prefill: { selectedRecording: 'rec-asked' },
    });
    expect(hub.pick()).toBe('rec-asked');
    expect(hub.answersHere()).toBe(true);

    await hub.pickRecording('rec-new');
    pendingQuestion.set(null);
    expect(hub.pick()).toBe('rec-new');
  });

  it('heads for browse through the hub option that leads there', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(true));
    expect(await hub.browse()).toBe(true);
    expect(submit).toHaveBeenCalledWith({ selectedNeed: 'need-browse' });
    expect(hub.view()).toBe('browse');
  });

  /** Lets the walk's effect run and its answer settle. */
  const walk = async () => {
    TestBed.tick();
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    TestBed.tick();
  };
  /** As the session does: a taken answer closes the question, and it works on. */
  const takeAnswers = () =>
    submit.mockImplementation(async () => {
      pendingQuestion.set(null);
      state.set('working');
      return true;
    });
  const ask = (question: PendingQuestion) => {
    pendingQuestion.set(question);
    state.set('asking');
  };
  const browseQuestion: PendingQuestion = {
    guid: 'browse-step',
    fieldKeys: ['selectedRecording'],
    required: ['selectedRecording'],
    schema: { type: 'object', properties: { selectedRecording: { type: 'string' } } },
    prefill: { selectedRecording: 'rec-old' },
  };
  /** The analysis on entry: a question, and (`withBack`) the way back next to it. */
  const analysisQuestion = (withBack: boolean): PendingQuestion => ({
    guid: 'ask-step',
    fieldKeys: withBack ? ['message', 'back'] : ['message'],
    required: [],
    schema: {
      type: 'object',
      properties: { message: { type: 'string' }, ...(withBack ? { back: { type: 'boolean' } } : {}) },
    },
  });

  it('picks a recording from the hub: enters browse, then answers it once it asks', async () => {
    const hub = TestBed.inject(HubViewState);
    takeAnswers();
    stack.set([HUB]);
    ask(hubQuestion(true));
    expect(hub.canPick()).toBe(true);

    expect(hub.pickVia('rec-1')).toBe(true);
    expect(hub.pick()).toBe('rec-1');
    expect(hub.syncing()).toBe(true);
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-browse' });
    expect(hub.busy()).toBe(true);

    // Browse asks (its prefill is the old pick): the pick on its way answers it.
    stack.set([HUB, task('pick-recording')]);
    ask(browseQuestion);
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ selectedRecording: 'rec-1' });
    expect(hub.pick()).toBe('rec-1');
    expect(hub.syncing()).toBe(false);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('leaves a running task first when a recording is picked there', async () => {
    const hub = TestBed.inject(HubViewState);
    takeAnswers();
    stack.set([HUB, task('play-recording')]);
    ask(backQuestion);
    expect(hub.pickVia('rec-2')).toBe(true);
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ back: true });

    // Back in the hub, it asks what to do: browse is next.
    stack.set([HUB]);
    ask(hubQuestion(false));
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-browse' });
    expect(hub.pick()).toBe('rec-2');
  });

  it('says so, and goes back to the pick before, when nothing the session asks leads to browse', async () => {
    const hub = TestBed.inject(HubViewState);
    steps.set([{ actorSymbolRef: 'human', line: '{"selectedRecording":"rec-kept"}' }]);
    stack.set([HUB, task('ask-recording')]);
    ask(analysisQuestion(false));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    hub.pickVia('rec-1');
    await walk();
    expect(hub.pick()).toBe('rec-1');
    vi.advanceTimersByTime(STUCK_TIMEOUT_MS);
    expect(submit).not.toHaveBeenCalled();
    expect(hub.pick()).toBe('rec-kept');
    expect(hub.syncing()).toBe(false);
    expect(hub.stuck()?.message).toMatch(/noch in der Analyse .* Aufnahme nicht übernommen/);
    expect(hub.stuck()?.wanted).toEqual({ view: 'browse', recording: 'rec-1' });
    warn.mockRestore();
  });

  it('keeps a destination waiting, without a limit, while the session is still at work', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('ask-recording')]);
    pendingQuestion.set(null);
    state.set('working');
    hub.pickVia('rec-1');
    await walk();
    vi.advanceTimersByTime(SWITCH_TIMEOUT_MS * 10);
    expect(hub.pick()).toBe('rec-1');
    expect(hub.busy()).toBe(true);
    expect(hub.stuck()).toBeNull();
    expect(hub.error()).toBeNull();
  });

  it('takes no pick, and says nothing of its own, once the session is over', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('play-recording')]);
    state.set('ended');
    expect(hub.pickVia('rec-1')).toBe(false);
    expect(hub.busy()).toBe(false);

    // Over while the pick waited: dropped quietly (the page offers the restart).
    state.set('working');
    hub.pickVia('rec-2');
    await walk();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    state.set('ended');
    await walk();
    expect(hub.pick()).toBeNull();
    expect(hub.syncing()).toBe(false);
    expect(hub.stuck()).toBeNull();
    expect(hub.error()).toBeNull();
    warn.mockRestore();
  });

  it('moves the session to the task a control stands for, and shows it at once', async () => {
    const hub = TestBed.inject(HubViewState);
    takeAnswers();
    stack.set([HUB]);
    ask(hubQuestion(false));
    hub.enter('play');
    expect(hub.shown()).toBe('play');
    expect(hub.busy()).toBe(true);
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-play' });
    expect(hub.busy()).toBe(true);

    // In play, closing the player leaves it again through its `back`.
    stack.set([HUB, task('play-recording')]);
    ask(backQuestion);
    await walk();
    expect(hub.syncing()).toBe(false);
    hub.enter('hub');
    expect(hub.shown()).toBe('hub');
    await walk();
    expect(submit).toHaveBeenLastCalledWith({ back: true });
    stack.set([HUB]);
    await walk();
    expect(hub.view()).toBe('hub');
    expect(hub.busy()).toBe(false);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('keeps one destination, the last one asked for', async () => {
    const hub = TestBed.inject(HubViewState);
    takeAnswers();
    stack.set([HUB, task('ask-recording')]);
    pendingQuestion.set(null);
    state.set('working');
    // Analyse → Diskussion → Analyse while the session answers: it stays where it is.
    hub.enter('hub');
    expect(hub.shown()).toBe('hub');
    hub.enter('analysis');
    expect(hub.shown()).toBe('analysis');
    ask(analysisQuestion(true));
    await walk();
    expect(submit).not.toHaveBeenCalled();
    expect(hub.syncing()).toBe(false);

    // A pick on its way, replaced by a tab: the session's own pick counts again.
    hub.pickVia('rec-1');
    hub.enter('hub');
    expect(hub.pick()).toBeNull();
    await walk();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenLastCalledWith({ back: true });
  });

  it('leaves the analysis from its first question, by the way back it offers next to it', async () => {
    const hub = TestBed.inject(HubViewState);
    takeAnswers();
    stack.set([HUB, task('ask-recording')]);
    ask(analysisQuestion(true));
    expect(hub.ask()).not.toBeNull();
    hub.enter('hub');
    await walk();
    expect(submit).toHaveBeenCalledWith({ back: true });
    stack.set([HUB]);
    await walk();
    expect(hub.shown()).toBe('hub');
    expect(hub.syncing()).toBe(false);
  });

  it('is back where the session is, and says so, when the session offers no way there', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('ask-recording')]);
    ask(analysisQuestion(false));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    hub.enter('hub');
    await walk();
    expect(hub.shown()).toBe('hub');
    vi.advanceTimersByTime(STUCK_TIMEOUT_MS - 1);
    expect(hub.syncing()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(submit).not.toHaveBeenCalled();
    expect(hub.shown()).toBe('analysis');
    expect(hub.busy()).toBe(false);
    expect(hub.stuck()?.message).toMatch(/noch in der Analyse .* Wechsel nicht übernommen/);

    // Trying again once the way back is there gets the session to the hub.
    takeAnswers();
    hub.retry();
    expect(hub.stuck()).toBeNull();
    ask(analysisQuestion(true));
    await walk();
    expect(submit).toHaveBeenCalledWith({ back: true });
    warn.mockRestore();
  });

  it('gives a destination up when the session does not take an answer on the way', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    ask(hubQuestion(false));
    submit.mockImplementation(async () => {
      error.set('That question is no longer open.');
      return false;
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    hub.enter('play');
    await walk();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(hub.shown()).toBe('hub');
    expect(hub.stuck()?.wanted).toEqual({ view: 'play' });
    warn.mockRestore();
  });

  it('follows a move it did not ask for (an answer given in the support widget)', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('ask-recording')]);
    expect(hub.shown()).toBe('analysis');
    stack.set([HUB]);
    expect(hub.shown()).toBe('hub');
    stack.set([HUB, task('ask-recording')]);
    expect(hub.shown()).toBe('analysis');
    expect(hub.syncing()).toBe(false);
  });

  it('never submits a disabled option', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(true));
    expect(await hub.choose(hub.choice()!.options[1])).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    expect(hub.view()).toBe('hub');
  });

  it('goes back to the hub by answering the task’s `back` facet', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('play-recording')]);
    expect(hub.canGoBack()).toBe(false);
    pendingQuestion.set(backQuestion);
    expect(hub.canGoBack()).toBe(true);

    expect(await hub.back()).toBe(true);
    expect(submit).toHaveBeenCalledWith({ back: true });
    expect(hub.view()).toBe('hub');
  });

  it('stays where it is and says why when the session does not take the answer', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(false));
    submit.mockImplementation(async () => {
      error.set('Your answer was not accepted (400): disabled option');
      return false;
    });
    expect(await hub.choose(hub.choice()!.options[1])).toBe(false);
    expect(hub.view()).toBe('hub');
    expect(hub.error()).toContain('not accepted');
    expect(hub.submitting()).toBeNull();
  });
});
