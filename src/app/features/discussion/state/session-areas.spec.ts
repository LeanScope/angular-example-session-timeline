import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { LeanScopeSessionBinding, provideSessionBinding } from '../../../leanscope/binding/session-binding';
import { DiscussionService } from './discussion.service';
import { SlotService } from './slot.service';
import { DiscussionUiState } from './discussion-ui.state';
import { DISCUSSION_BINDING, askedPlaceOf, recordingOf, stuckText } from './session-areas';

const HUB: ChoreoStackFrame = { scenarioGuid: 'hub', scenarioCustomId: 'main' };
const question = (keys: string[], properties: Record<string, unknown> = {}): PendingQuestion => ({
  guid: `step-${keys.join('-')}`,
  fieldKeys: keys,
  required: [],
  schema: { type: 'object', properties: Object.fromEntries(keys.map((k) => [k, properties[k] ?? { type: 'string' }])) as never },
});

describe('the recordings app on its session binding', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([HUB]);
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const state = signal('asking');
  const values = signal<Record<string, unknown>>({});
  const error = signal<string | null>(null);
  const submit = vi.fn(async (_answer: Record<string, unknown>, _options?: unknown) => true);
  const parkFile = vi.fn((file: File) => `pending://${file.name}`);
  const session = {
    choreoStack: stack,
    pendingQuestion,
    state,
    values,
    error,
    submit,
    parkFile,
    moveSupported: signal(false),
    addressChoreo: signal<string | null>(null),
    takeAddressChoreo: () => null,
    session: signal({ sessionToken: 'tok' }),
  };
  let binding: LeanScopeSessionBinding;

  const walk = async () => {
    for (let i = 0; i < 4; i++) {
      TestBed.tick();
      await Promise.resolve();
      await Promise.resolve();
    }
    TestBed.tick();
  };

  beforeEach(() => {
    stack.set([HUB]);
    pendingQuestion.set(null);
    state.set('asking');
    values.set({});
    submit.mockReset().mockResolvedValue(true);
    parkFile.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideSessionBinding(DISCUSSION_BINDING),
        SlotService,
        { provide: DiscussionUiState, useValue: { askedPlace: signal(null) } },
        { provide: DiscussionService, useValue: { session } },
      ],
    });
    binding = TestBed.inject(LeanScopeSessionBinding);
  });

  it('maps the hub’s tasks to its areas by their customId', () => {
    const areas: Record<string, string> = {
      'pick-recording': 'browse',
      'play-recording': 'play',
      'comment-recording': 'comment',
      'analyze-recording': 'analysis',
    };
    for (const [customId, area] of Object.entries(areas)) {
      stack.set([HUB, { scenarioGuid: `g-${customId}`, scenarioCustomId: customId }]);
      expect(binding.sessionArea()).toBe(area);
    }
  });

  it('answers the hub’s own questions itself, and leaves a director’s free text to the widget', () => {
    expect(binding.hostSlots()).toEqual(['selectedNeed', 'needInput', 'back', 'selectedRecording']);
  });

  it('reads the session’s recording as a guid', () => {
    expect(recordingOf(binding)).toBeNull();
    values.set({ selectedRecording: ' rec-1 ' });
    expect(recordingOf(binding)).toBe('rec-1');
    values.set({ selectedRecording: 42 });
    expect(recordingOf(binding)).toBeNull();
  });

  it('finds the place of a discussion input the session asks for on its own', () => {
    expect(askedPlaceOf(binding)).toBeNull();
    pendingQuestion.set(question(['document']));
    expect(askedPlaceOf(binding)).toEqual({ kind: 'zone', zone: 'interview-guide' });
    pendingQuestion.set(question(['participants']));
    expect(askedPlaceOf(binding)).toEqual({ kind: 'cast', role: 'participants' });
    // Other keys, and forms with several fields, have no place.
    pendingQuestion.set(question(['message']));
    expect(askedPlaceOf(binding)).toBeNull();
    pendingQuestion.set(question(['document', 'screener']));
    expect(askedPlaceOf(binding)).toBeNull();
  });

  it('says in German where the session still is, and what it did not take', () => {
    expect(stuckText({ wanted: { area: 'home' }, sessionArea: 'analysis', reason: 'blocked' })).toBe(
      'Die Sitzung ist noch in der Analyse und hat den Wechsel nicht übernommen.',
    );
    expect(
      stuckText({ wanted: { area: 'browse', values: { recording: 'rec-1' } }, sessionArea: 'browse', reason: 'refused' }),
    ).toBe('Die Sitzung ist noch in der Aufnahmewahl und hat die gewählte Aufnahme nicht übernommen.');
    expect(
      stuckText({ wanted: { area: 'analysis' }, sessionArea: 'home', reason: 'unavailable', detail: 'Aufnahme gewählt' }),
    ).toBe('Die Sitzung ist noch in der Übersicht und hat den Wechsel nicht übernommen. Es fehlt: Aufnahme gewählt.');
  });

  describe('SlotService', () => {
    const file = (name: string) => new File(['x'], name, { type: 'application/pdf' });
    const fileQuestion = question(['brief'], { brief: { type: 'string', format: 'data-url' } });

    it('takes a dismissed document back', async () => {
      const slots = TestBed.inject(SlotService);
      state.set('working');
      slots.drop('study-brief', [file('alt.pdf')]);
      slots.dismiss(slots.jobsOf('study-brief')[0].id);
      pendingQuestion.set(fileQuestion);
      state.set('asking');
      await walk();
      expect(submit).not.toHaveBeenCalled();
      expect(slots.jobsOf('study-brief')).toEqual([]);
    });

    it('says so when the question takes no file', async () => {
      const slots = TestBed.inject(SlotService);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      pendingQuestion.set(question(['brief']));
      slots.drop('study-brief', [file('angebot.pdf')]);
      await walk();
      expect(submit).not.toHaveBeenCalled();
      expect(slots.jobsOf('study-brief')[0]).toMatchObject({ state: 'error', message: 'Die Frage nimmt keine Datei an.' });
      vi.restoreAllMocks();
    });
  });
});
