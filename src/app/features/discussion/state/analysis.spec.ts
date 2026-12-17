import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ChoreoStackFrame, PendingQuestion } from '../../../leanscope/agent-server.types';
import { AnalysisState, answerAfter } from './analysis';
import { DiscussionService } from './discussion.service';
import { HubViewState } from './hub-view';

const human = (line: string) => ({ actorSymbolRef: 'human', line });
const agent = (line: string) => ({ actorSymbolRef: 'agent-1', line });

describe('answerAfter', () => {
  it('is the first agent line after the question, never a form answer', () => {
    const steps = [agent('Was möchtest du wissen?'), human('{"message":"Wer?"}'), agent('{"kind":"review"}'), agent('**Maren** spricht viel.')];
    expect(answerAfter(steps, 1)).toBe('**Maren** spricht viel.');
  });

  it('is null while no answer has come', () => {
    expect(answerAfter([agent('Hallo'), human('{"message":"Wer?"}')], 1)).toBeNull();
  });
});

describe('AnalysisState', () => {
  const stack = signal<readonly ChoreoStackFrame[]>([]);
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const error = signal<string | null>(null);
  const steps = signal<{ actorSymbolRef: string | null; line: string }[]>([]);
  const submit = vi.fn(async (_answer: Record<string, unknown>) => true);
  const messageAsk: PendingQuestion = {
    guid: 'ask-step',
    question: 'Was möchtest du über die gewählte Aufnahme wissen?',
    fieldKeys: ['message'],
    required: ['message'],
    schema: { type: 'object', properties: { message: { type: 'string', maxLength: 150 } } },
  };

  beforeEach(() => {
    stack.set([{ scenarioGuid: 'hub', scenarioCustomId: 'main' }, { scenarioGuid: 'ask', scenarioCustomId: 'ask-recording' }]);
    pendingQuestion.set(messageAsk);
    steps.set([human('{"selectedRecording":"rec-1"}'), agent('Was möchtest du über die gewählte Aufnahme wissen?')]);
    submit.mockReset().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        HubViewState,
        AnalysisState,
        { provide: DiscussionService, useValue: { session: { choreoStack: stack, pendingQuestion, error, submit, steps } } },
      ],
    });
  });

  it('asks the question, then shows the answer the session gives', async () => {
    const analysis = TestBed.inject(AnalysisState);
    expect(TestBed.inject(HubViewState).running()).toBe('analysis');
    expect(analysis.canAsk()).toBe(true);
    expect(analysis.maxLength()).toBe(150);

    expect(await analysis.ask('  Wer spricht am meisten? ')).toBe(true);
    expect(submit).toHaveBeenCalledWith({ message: 'Wer spricht am meisten?' });
    expect(analysis.turns()).toEqual([{ question: 'Wer spricht am meisten?', answer: null }]);
    expect(analysis.waiting()).toBe(true);
    expect(analysis.canAsk()).toBe(false);

    steps.update((list) => [...list, human('{"message":"Wer spricht am meisten?"}'), agent('Vor allem **Maren**.')]);
    expect(analysis.turns()[0].answer).toBe('Vor allem **Maren**.');
    expect(analysis.waiting()).toBe(false);
  });

  it('drops the question when the session does not take it', async () => {
    const analysis = TestBed.inject(AnalysisState);
    submit.mockResolvedValue(false);
    expect(await analysis.ask('Wer?')).toBe(false);
    expect(analysis.turns()).toEqual([]);
  });

  it('asks nothing while the task takes no question', async () => {
    const analysis = TestBed.inject(AnalysisState);
    pendingQuestion.set(null);
    expect(analysis.canAsk()).toBe(false);
    expect(await analysis.ask('Wer?')).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });
});
