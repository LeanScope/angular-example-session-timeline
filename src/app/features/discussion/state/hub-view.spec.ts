import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame } from '../../../leanscope/agent-server.types';
import { LeanScopeSessionService } from '../../../leanscope/leanscope-session.service';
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

describe('HubViewState', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([]);

  beforeEach(() => {
    vi.useFakeTimers();
    stack.set([]);
    TestBed.configureTestingModule({
      providers: [HubViewState, { provide: LeanScopeSessionService, useValue: { choreoStack: stack } }],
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
});
