import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { AnalysisState, answerAfter, withRecording } from './analysis';
import { LeanScopeSessionBinding, provideSessionBinding } from '../../../leanscope/binding/session-binding';
import { DiscussionService } from './discussion.service';
import { DISCUSSION_BINDING } from './session-areas';

const human = (line: string) => ({ actorSymbolRef: 'human', line });
const agent = (line: string) => ({ actorSymbolRef: 'agent-1', line });

describe('answerAfter', () => {
  it('is the first agent line after the question, never a form answer', () => {
    const steps = [agent('Was möchtest du wissen?'), human('{"message":"Wer?"}'), agent('{"kind":"review"}'), agent('**Maren** spricht viel.')];
    expect(answerAfter(steps, 1)).toBe('**Maren** spricht viel.');
  });

  it('still is that answer once the session waits on its next question (a human step with no line)', () => {
    const steps = [human('{"selectedNeed":"need-ask"}'), agent('**Maren** spricht viel.'), human('')];
    expect(answerAfter(steps, 1)).toBe('**Maren** spricht viel.');
  });

  it('is not the answer to the next question', () => {
    const steps = [human('{"message":"Wer?"}'), human('{"message":"Und Karl?"}'), agent('Karl schweigt.')];
    expect(answerAfter(steps, 1, 1)).toBeNull();
    expect(answerAfter(steps, 2)).toBe('Karl schweigt.');
  });

  it('is null while no answer has come', () => {
    expect(answerAfter([agent('Hallo'), human('{"message":"Wer?"}')], 1)).toBeNull();
  });
});

describe('withRecording (workaround)', () => {
  it('names the recording after the question, and leaves it alone without one', () => {
    expect(withRecording('Wer?', 'rec-1')).toBe('Wer?\n\n(selectedRecording: rec-1)');
    expect(withRecording('Wer?', null)).toBe('Wer?');
  });
});

describe('AnalysisState', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([]);
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const error = signal<string | null>(null);
  const state = signal('asking');
  const values = signal<Record<string, unknown>>({});
  const steps = signal<{ actorSymbolRef: string | null; line: string }[]>([]);
  const submit = vi.fn(async (_answer: Record<string, unknown>, _options?: unknown) => true);
  const session = {
    choreoStack: stack, pendingQuestion, error, submit, steps, state, values, moveSupported: signal(false),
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
    expect(analysis.turns()).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
    expect(analysis.waiting()).toBe(true);
    expect(analysis.canAsk()).toBe(false);

    steps.update((list) => [...list, human('{"message":"Wer spricht am meisten?"}'), agent('Vor allem **Maren**.')]);
    expect(analysis.turns()[0].answer).toBe('Vor allem **Maren**.');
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
      steps.update((list) => [...list, human('{"selectedNeed":"need-ask"}'), agent('Stell gerne eine Frage zur gewählten Aufnahme.')]);
      expect(analysis.turns()).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
      pendingQuestion.set(messageAsk);
      state.set('asking');
      await walk();
      expect(submit).toHaveBeenLastCalledWith({ message: text }, { submissionStep: 'ask-step' });
      expect(submit).toHaveBeenCalledTimes(2);
      expect(analysis.turns()).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
      steps.update((list) => [...list, human('{"message":"Wer spricht am meisten?"}'), agent('Vor allem **Maren**.')]);
      expect(analysis.turns()).toEqual([{ question: 'Wer spricht am meisten?', answer: 'Vor allem **Maren**.' }]);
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

    steps.update((list) => [...list, human('{"message":"…"}'), agent('**Sandra** mag die Zwei.')]);
    expect(analysis.turns()).toEqual([{ question: 'Wer fand die Plakate am besten?', answer: '**Sandra** mag die Zwei.' }]);
  });

  it('starts a new conversation when the session holds another recording', async () => {
    const analysis = TestBed.inject(AnalysisState);
    const asked = analysis.ask('Wer?');
    await walk();
    await asked;
    expect(analysis.turns()).toHaveLength(1);
    values.set({ selectedRecording: 'rec-2' });
    TestBed.tick();
    expect(analysis.turns()).toEqual([]);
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
