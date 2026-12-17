import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { DiscussionService } from './discussion.service';
import { HubViewState, SWITCH_TIMEOUT_MS, viewOf } from './hub-view';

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

  it('picks a recording from the hub: enters browse, then answers it once it asks', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(true));
    expect(hub.canPick()).toBe(true);

    expect(await hub.pickVia('rec-1')).toBe(true);
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-browse' });
    expect(hub.pick()).toBe('rec-1');
    expect(hub.busy()).toBe(true);

    // Browse asks (its prefill is the old pick): the queued pick answers it.
    stack.set([HUB, task('pick-recording')]);
    pendingQuestion.set({
      guid: 'browse-step',
      fieldKeys: ['selectedRecording'],
      required: ['selectedRecording'],
      schema: { type: 'object', properties: { selectedRecording: { type: 'string' } } },
      prefill: { selectedRecording: 'rec-old' },
    });
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ selectedRecording: 'rec-1' });
    expect(hub.pick()).toBe('rec-1');
  });

  it('leaves a running task first when a recording is picked there', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('play-recording')]);
    pendingQuestion.set(backQuestion);
    expect(await hub.pickVia('rec-2')).toBe(true);
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ back: true });

    // Back in the hub, it asks what to do: browse is next.
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(false));
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-browse' });
    expect(hub.pick()).toBe('rec-2');
  });

  it('gives a queued pick up when browse never asks', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(true));
    await hub.pickVia('rec-1');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.advanceTimersByTime(SWITCH_TIMEOUT_MS * 3);
    expect(hub.pick()).toBeNull();
    expect(hub.error()).toMatch(/nicht übernommen/);
    warn.mockRestore();
  });

  it('keeps a queued pick waiting while the session is still at work', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('ask-recording')]);
    pendingQuestion.set(null);
    state.set('working');
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    await hub.pickVia('rec-1');
    vi.advanceTimersByTime(SWITCH_TIMEOUT_MS * 3);
    expect(hub.pick()).toBe('rec-1');
    expect(hub.busy()).toBe(true);
    expect(hub.error()).toBeNull();
    info.mockRestore();
  });

  it('takes no pick, and says nothing of its own, once the session is over', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB, task('play-recording')]);
    state.set('ended');
    expect(await hub.pickVia('rec-1')).toBe(false);
    expect(hub.busy()).toBe(false);

    // Over while the pick waited: dropped quietly (the page offers the restart).
    state.set('working');
    await hub.pickVia('rec-2');
    state.set('ended');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.advanceTimersByTime(SWITCH_TIMEOUT_MS * 3);
    expect(hub.pick()).toBeNull();
    expect(hub.error()).toBeNull();
    warn.mockRestore();
  });

  it('moves the session to the task a control stands for, in the background', async () => {
    const hub = TestBed.inject(HubViewState);
    stack.set([HUB]);
    pendingQuestion.set(hubQuestion(false));
    hub.enter('play');
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-play' });

    // In play, closing the player leaves it again through its `back`.
    stack.set([HUB, task('play-recording')]);
    pendingQuestion.set(backQuestion);
    hub.enter('hub');
    TestBed.tick();
    await Promise.resolve();
    expect(submit).toHaveBeenLastCalledWith({ back: true });
    stack.set([HUB]);
    TestBed.tick();
    expect(hub.view()).toBe('hub');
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
