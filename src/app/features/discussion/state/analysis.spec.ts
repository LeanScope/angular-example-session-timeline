import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { AnalysisState, activityLabel, examplesOf, withRecording } from './analysis';
import { LeanScopeSessionBinding, provideSessionBinding } from '../../../leanscope/binding/session-binding';
import { DiscussionService } from './discussion.service';
import { DISCUSSION_BINDING } from './session-areas';

let n = 0;
const human = (line: string) => ({ guid: `h${++n}`, actorSymbolRef: 'human', line });
const agent = (line: string) => ({ guid: `a${++n}`, actorSymbolRef: 'agent-1', line });
const withNote = (text: string) => `${text}\n\n(selectedRecording: rec-1)`;
const fieldLine = (text: string) => JSON.stringify({ message: withNote(text) });
const optionLine = (text: string) => JSON.stringify({ selectedNeed: 'need-ask', needInput: { message: withNote(text) } });
/** The turns without their ids. */
const qa = (analysis: AnalysisState) => analysis.turns().map(({ question, answer }) => ({ question, answer }));

describe('withRecording (workaround)', () => {
  it('names the recording after the question, and leaves it alone without one', () => {
    expect(withRecording('Wer?', 'rec-1')).toBe('Wer?\n\n(selectedRecording: rec-1)');
    expect(withRecording('Wer?', null)).toBe('Wer?');
  });
});

describe('examplesOf', () => {
  it('reads the field’s examples, or its items’, as texts', () => {
    expect(examplesOf({ type: 'string', examples: ['Wer?', ' Wer? ', 3, ''] })).toEqual(['Wer?']);
    expect(examplesOf({ type: 'array', items: { type: 'string', examples: ['Wo?'] } })).toEqual(['Wo?']);
    expect(examplesOf({ type: 'string' })).toEqual([]);
    expect(examplesOf(null)).toEqual([]);
  });
});

describe('activityLabel', () => {
  it('names a known tool in German, keeps a real title, and never shows a raw tool name', () => {
    expect(activityLabel('query_graphql', 'query_graphql')).toBe('Aufnahme durchsuchen');
    expect(activityLabel('fetch_quotes', ' Zitate holen ')).toBe('Zitate holen');
    expect(activityLabel('fetch_quotes', 'fetch_quotes')).toBeNull();
    expect(activityLabel()).toBeNull();
  });
});

describe('AnalysisState', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([]);
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const error = signal<string | null>(null);
  const state = signal('asking');
  const values = signal<Record<string, unknown>>({});
  const steps = signal<{ guid: string; actorSymbolRef: string | null; line: string }[]>([]);
  const submit = vi.fn(async (_answer: Record<string, unknown>, _options?: unknown) => true);
  const session = {
    choreoStack: stack, pendingQuestion, error, submit, steps, state, values, moveSupported: signal(false),
    session: signal({ sessionToken: 'token-1' }),
    addressChoreo: signal<string | null>(null), takeAddressChoreo: () => null,
  };
  const messageAsk: PendingQuestion = {
    guid: 'ask-step',
    question: 'Was möchtest du über die gewählte Aufnahme wissen?',
    fieldKeys: ['message'],
    required: ['message'],
    schema: { type: 'object', properties: { message: { type: 'string', maxLength: 150 } } },
  };
  /** The task's own choice after an answer: another question, or back. */
  const choiceAsk: PendingQuestion = {
    guid: 'answer-step',
    fieldKeys: ['selectedNeed'],
    required: ['selectedNeed'],
    schema: {
      type: 'object',
      properties: {
        selectedNeed: {
          type: 'string',
          oneOf: [
            { const: 'need-back', title: 'Zurück zur Übersicht', inputSchema: { type: 'object', properties: { back: { type: 'boolean' } } } },
            { const: 'need-ask', title: 'Frage stellen', inputSchema: { type: 'object', properties: { message: { type: 'string' } } } },
          ],
        },
      },
    },
  };
  /** Lets the binding hand the question over (its effects, then the answer it sent). */
  const walk = async () => {
    for (let i = 0; i < 4; i++) {
      TestBed.tick();
      await Promise.resolve();
      await Promise.resolve();
    }
    TestBed.tick();
  };
  /** The session takes answers as the real one does: the question is gone, and it works. */
  const takeAnswers = () =>
    submit.mockImplementation(async () => {
      pendingQuestion.set(null);
      state.set('working');
      return true;
    });

  beforeEach(() => {
    stack.set([{ scenarioGuid: 'hub', scenarioCustomId: 'main' }, { scenarioGuid: 'ask', scenarioCustomId: 'analyze-recording' }]);
    pendingQuestion.set(messageAsk);
    state.set('asking');
    values.set({ selectedRecording: 'rec-1' });
    steps.set([human('{"selectedRecording":"rec-1"}'), agent('Was möchtest du über die gewählte Aufnahme wissen?')]);
    submit.mockReset();
    takeAnswers();
    TestBed.configureTestingModule({
      providers: [
        provideSessionBinding(DISCUSSION_BINDING),
        AnalysisState,
        { provide: DiscussionService, useValue: { session } },
      ],
    });
  });

  it('asks the question, then shows the answer the session gives', async () => {
    const analysis = TestBed.inject(AnalysisState);
    expect(TestBed.inject(LeanScopeSessionBinding).sessionArea()).toBe('analysis');
    expect(analysis.canAsk()).toBe(true);
    // WORKAROUND (see `withRecording`): the recording’s note takes room from the question.
    expect(analysis.maxLength()).toBe(150 - '\n\n(selectedRecording: rec-1)'.length);

    const asked = analysis.ask('  Wer spricht am meisten? ');
    await walk();
    expect(await asked).toBe(true);
    expect(submit).toHaveBeenCalledWith(
      { message: 'Wer spricht am meisten?\n\n(selectedRecording: rec-1)' },
      { submissionStep: 'ask-step' },
    );
    expect(qa(analysis)).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
    expect(analysis.waiting()).toBe(true);
    expect(analysis.canAsk()).toBe(false);

    steps.update((list) => [...list, human(fieldLine('Wer spricht am meisten?')), agent('Vor allem **Maren**.')]);
    expect(qa(analysis)).toEqual([{ question: 'Wer spricht am meisten?', answer: 'Vor allem **Maren**.' }]);
    // The session asks again: the next question can go in.
    pendingQuestion.set(choiceAsk);
    state.set('asking');
    await walk();
    expect(analysis.waiting()).toBe(false);
    expect(analysis.canAsk()).toBe(true);
  });

  describe('against a choice whose options carry no form (agent server older than 0.211.0, as recorded in 2449)', () => {
    /** The analysis's choice exactly as the server sends it: titles, no `inputSchema`. */
    const bareChoice: PendingQuestion = {
      guid: 'invite-step',
      fieldKeys: ['selectedNeed'],
      required: ['selectedNeed'],
      schema: {
        type: 'object',
        properties: {
          selectedNeed: {
            type: 'string',
            oneOf: [
              { const: 'need-back', title: 'Zurück zur Übersicht', description: '', disabled: false, isHandoff: false },
              { const: 'need-ask', title: 'Frage stellen', description: '', disabled: false, isHandoff: false },
            ],
          },
        },
        'x-utteranceField': 'message',
      } as PendingQuestion['schema'],
    };

    it('takes a question: picks "Frage stellen", then answers the form the task asks next', async () => {
      const analysis = TestBed.inject(AnalysisState);
      pendingQuestion.set(bareChoice);
      expect(analysis.canAsk()).toBe(true);

      const asked = analysis.ask('Wer spricht am meisten?');
      await walk();
      expect(await asked).toBe(true);
      const text = 'Wer spricht am meisten?\n\n(selectedRecording: rec-1)';
      expect(submit).toHaveBeenLastCalledWith(
        { selectedNeed: 'need-ask', needInput: { message: text } },
        { submissionStep: 'invite-step' },
      );
      // The option had no form, so the task invites and asks for the text itself: it goes in once
      // more, and the invitation is not taken for the answer.
      steps.update((list) => [...list, human(optionLine('Wer spricht am meisten?')), agent('Stell gerne eine Frage zur gewählten Aufnahme.')]);
      expect(qa(analysis)).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
      pendingQuestion.set(messageAsk);
      state.set('asking');
      await walk();
      expect(submit).toHaveBeenLastCalledWith({ message: text }, { submissionStep: 'ask-step' });
      expect(submit).toHaveBeenCalledTimes(2);
      expect(qa(analysis)).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
      steps.update((list) => [...list, human(fieldLine('Wer spricht am meisten?')), agent('Vor allem **Maren**.')]);
      expect(qa(analysis)).toEqual([{ question: 'Wer spricht am meisten?', answer: 'Vor allem **Maren**.' }]);
    });

    it('leaves the task by its "Zurück" option', async () => {
      const binding = TestBed.inject(LeanScopeSessionBinding);
      pendingQuestion.set(bareChoice);
      expect(binding.understood()).toBe(true);
      void binding.area('home').enter();
      await walk();
      expect(submit).toHaveBeenLastCalledWith({ selectedNeed: 'need-back' }, { submissionStep: 'invite-step' });
    });

    it('reads no title once an option says what it asks', () => {
      const analysis = TestBed.inject(AnalysisState);
      const named = structuredClone(bareChoice);
      const options = named.schema!.properties!['selectedNeed'].oneOf!;
      options[0].inputSchema = { type: 'object', properties: { back: { type: 'boolean' } } };
      // "Frage stellen" still has no form: the title is not trusted any more.
      pendingQuestion.set(named);
      expect(analysis.canAsk()).toBe(false);
    });
  });

  it('sends the question with the option of the task’s own choice whose form asks for it', async () => {
    const analysis = TestBed.inject(AnalysisState);
    pendingQuestion.set(choiceAsk);
    expect(analysis.canAsk()).toBe(true);

    const asked = analysis.ask('Wer fand die Plakate am besten?');
    await walk();
    expect(await asked).toBe(true);
    expect(submit).toHaveBeenLastCalledWith(
      { selectedNeed: 'need-ask', needInput: { message: 'Wer fand die Plakate am besten?\n\n(selectedRecording: rec-1)' } },
      { submissionStep: 'answer-step' },
    );
    expect(submit).toHaveBeenCalledTimes(1);

    steps.update((list) => [...list, human(optionLine('Wer fand die Plakate am besten?')), agent('**Sandra** mag die Zwei.')]);
    expect(qa(analysis)).toEqual([{ question: 'Wer fand die Plakate am besten?', answer: '**Sandra** mag die Zwei.' }]);
  });

  it('shows the answer although a step before it leaves the record after the question went in', async () => {
    const analysis = TestBed.inject(AnalysisState);
    // The hub's prompt a move abandoned is still on the page; the task asks in its own step.
    const abandoned = human('');
    const prompt = human('');
    steps.update((list) => [...list, abandoned, agent('Was möchtest du wissen?'), prompt]);
    pendingQuestion.set(choiceAsk);

    const asked = analysis.ask('Wie stehen sie zur Regionalität?');
    await walk();
    expect(await asked).toBe(true);

    // The server takes the abandoned prompt out of the record only now (its DELETE frame comes
    // late), fills the task's prompt with the answer sent, and answers.
    steps.update((list) => [
      ...list
        .filter((s) => s.guid !== abandoned.guid)
        .map((s) => (s.guid === prompt.guid ? { ...s, line: optionLine('Wie stehen sie zur Regionalität?') } : s)),
      agent('Klar **regional und nahbar**.'),
    ]);
    expect(qa(analysis)).toEqual([{ question: 'Wie stehen sie zur Regionalität?', answer: 'Klar **regional und nahbar**.' }]);
  });

  it('shows the questions of the recording picked, and those of another again when it is back', async () => {
    const analysis = TestBed.inject(AnalysisState);
    const asked = analysis.ask('Wer?');
    await walk();
    await asked;
    steps.update((list) => [...list, human(fieldLine('Wer?')), agent('**Maren**.')]);
    expect(analysis.turns()).toHaveLength(1);
    values.set({ selectedRecording: 'rec-2' });
    TestBed.tick();
    expect(analysis.turns()).toEqual([]);
    values.set({ selectedRecording: 'rec-1' });
    expect(qa(analysis)).toEqual([{ question: 'Wer?', answer: '**Maren**.' }]);
  });

  describe('Verlauf leeren', () => {
    beforeEach(() => {
      localStorage.clear();
      steps.update((list) => [...list, human(fieldLine('Wer?')), agent('**Maren**.'), human(fieldLine('Und Karl?')), agent('Karl schweigt.')]);
    });

    it('hides the answers, and brings them back until the next answer comes', () => {
      const analysis = TestBed.inject(AnalysisState);
      expect(analysis.canClear()).toBe(true);
      analysis.clear();
      TestBed.tick();
      expect(analysis.turns()).toEqual([]);
      expect(analysis.canRestore()).toBe(true);
      expect(analysis.canClear()).toBe(false);

      analysis.restore();
      TestBed.tick();
      expect(qa(analysis).map((t) => t.question)).toEqual(['Wer?', 'Und Karl?']);
      expect(analysis.canRestore()).toBe(false);

      analysis.clear();
      TestBed.tick();
      steps.update((list) => [...list, human(fieldLine('Wo?')), agent('Im Studio.')]);
      TestBed.tick();
      expect(qa(analysis)).toEqual([{ question: 'Wo?', answer: 'Im Studio.' }]);
      expect(analysis.canRestore()).toBe(false);
    });

    it('keeps them hidden for the session after a reload', () => {
      TestBed.inject(AnalysisState).clear();
      TestBed.tick();
      expect(JSON.parse(localStorage.getItem('behavior-timeline.analysis.hidden.token-1')!)).toHaveLength(2);

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideSessionBinding(DISCUSSION_BINDING), AnalysisState, { provide: DiscussionService, useValue: { session } }],
      });
      const reloaded = TestBed.inject(AnalysisState);
      TestBed.tick();
      expect(reloaded.turns()).toEqual([]);
    });
  });

  it('offers the examples the task’s field names', () => {
    const analysis = TestBed.inject(AnalysisState);
    expect(analysis.examples()).toEqual([]);
    pendingQuestion.set({
      ...messageAsk,
      schema: { type: 'object', properties: { message: { type: 'string', examples: ['Wer spricht am meisten?'] } } },
    });
    expect(analysis.examples()).toEqual(['Wer spricht am meisten?']);
  });

  it('drops the question when the session does not take it', async () => {
    const analysis = TestBed.inject(AnalysisState);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    submit.mockReset().mockResolvedValue(false);
    const asked = analysis.ask('Wer?');
    await walk();
    expect(await asked).toBe(false);
    expect(analysis.turns()).toEqual([]);
    vi.restoreAllMocks();
  });

  it('asks nothing while the task takes no question', async () => {
    const analysis = TestBed.inject(AnalysisState);
    pendingQuestion.set(null);
    expect(analysis.canAsk()).toBe(false);
    expect(await analysis.ask('Wer?')).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });
});
