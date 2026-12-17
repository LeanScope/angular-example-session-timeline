import type { PendingQuestion } from '../../../leanscope/agent-server.types';
import { backAnswerOf, hubChoiceOf, keptRecordingOf, questionAskOf, recordingAskedBy, viewHintOf } from './hub-choice';

/** The hub's question as the agent server asks it (`need-choice-schema.ts`), play and comment still gated. */
function hubQuestion(gated = true): PendingQuestion {
  return {
    guid: 'hub-step',
    fieldKeys: ['selectedNeed'],
    required: ['selectedNeed'],
    schema: {
      type: 'object',
      title: 'Was möchtest du tun?',
      properties: {
        selectedNeed: {
          type: 'string',
          title: 'Was möchtest du tun?',
          oneOf: [
            { const: 'need-browse', title: 'Aufnahme wählen', description: 'Wähle eine der freigegebenen Aufnahmen.', disabled: false, isHandoff: false },
            { const: 'need-play', title: 'Abspielen', description: 'Spiele Stellen der gewählten Aufnahme ab.', disabled: gated, isHandoff: false },
            { const: 'need-comment', title: 'Kommentieren', description: 'Kommentiere Schritte der Aufnahme.', disabled: gated, isHandoff: false },
          ],
        },
      },
      required: ['selectedNeed'],
      'x-utteranceField': 'message',
    },
    prefill: { selectedNeed: 'need-browse' },
  };
}

const ask = (properties: Record<string, unknown>): PendingQuestion => ({
  guid: 'task-step',
  fieldKeys: Object.keys(properties),
  required: [],
  schema: { type: 'object', properties: properties as never },
});

/**
 * What 🔎 Aufnahme befragen asks after each answer (agent server `need-choice-schema.ts`): ask
 * again, or back to the hub, each option with its own form.
 */
const analysisChoice: PendingQuestion = {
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
          {
            const: 'need-ask',
            title: 'Frage stellen',
            inputSchema: { type: 'object', properties: { message: { type: 'string', maxLength: 200 } } },
          },
        ],
      },
    },
  },
};

describe('hubChoiceOf', () => {
  it('reads the options as the server offers them, disabled ones included', () => {
    expect(hubChoiceOf(hubQuestion())).toEqual({
      stepGuid: 'hub-step',
      prompt: 'Was möchtest du tun?',
      options: [
        { value: 'need-browse', title: 'Aufnahme wählen', description: 'Wähle eine der freigegebenen Aufnahmen.', disabled: false },
        { value: 'need-play', title: 'Abspielen', description: 'Spiele Stellen der gewählten Aufnahme ab.', disabled: true },
        { value: 'need-comment', title: 'Kommentieren', description: 'Kommentiere Schritte der Aufnahme.', disabled: true },
      ],
    });
    expect(hubChoiceOf(hubQuestion(false))!.options.every((o) => !o.disabled)).toBe(true);
  });

  it('is no hub choice for any other question', () => {
    expect(hubChoiceOf(null)).toBeNull();
    expect(hubChoiceOf(ask({ selectedRecording: { type: 'string', oneOf: [{ const: 'rec-1', title: 'Runde 1' }] } }))).toBeNull();
    expect(hubChoiceOf(ask({ selectedNeed: { type: 'string', oneOf: [{ const: '', title: 'nothing' }] } }))).toBeNull();
  });

  it('is no hub choice when its options bring their own forms (a task asks)', () => {
    expect(hubChoiceOf(analysisChoice)).toBeNull();
  });
});

describe('backAnswerOf', () => {
  it('answers the `back` facet with a value its schema takes', () => {
    expect(backAnswerOf(ask({ back: { type: 'boolean' } }))).toEqual({ back: true });
    expect(backAnswerOf(ask({ back: { type: 'string', oneOf: [{ const: 'x', disabled: true }, { const: 'hub', title: 'Zur Übersicht' }] } }))).toEqual({ back: 'hub' });
    expect(backAnswerOf(ask({ back: { type: 'string', enum: ['ok'] } }))).toEqual({ back: 'ok' });
    expect(backAnswerOf(ask({ back: { type: 'string' } }))).toEqual({ back: 'zurück' });
  });

  it('picks the option whose form is the `back` facet in a task’s own choice', () => {
    expect(backAnswerOf(analysisChoice)).toEqual({ selectedNeed: 'need-back', needInput: { back: true } });
  });

  it('picks the bare way back in a task’s own choice, and only there', () => {
    expect(backAnswerOf(bareChoice, true)).toEqual({ selectedNeed: 'need-back' });
    expect(backAnswerOf(bareChoice)).toBeNull();
    expect(backAnswerOf(hubQuestion(), true)).toBeNull();
  });

  it('is nothing while no task asks for it', () => {
    expect(backAnswerOf(hubQuestion())).toBeNull();
    expect(backAnswerOf(null)).toBeNull();
  });
});

describe('viewHintOf', () => {
  it('guesses the task from the option’s title', () => {
    expect(viewHintOf({ title: 'Aufnahme wählen' })).toBe('browse');
    expect(viewHintOf({ title: '▶️ Abspielen' })).toBe('play');
    expect(viewHintOf({ title: 'Kommentieren' })).toBe('comment');
    expect(viewHintOf({ title: 'Aufnahme befragen' })).toBe('analysis');
    expect(viewHintOf({ title: 'Die Person möchte Fragen zur gewählten Aufnahme stellen' })).toBe('analysis');
    expect(viewHintOf({ title: 'Etwas anderes' })).toBeNull();
  });
});

/** The same choice with bare options: the session asks the picked need's form next. */
const bareChoice: PendingQuestion = {
  guid: 'answer-step',
  fieldKeys: ['selectedNeed'],
  required: ['selectedNeed'],
  schema: {
    type: 'object',
    properties: {
      selectedNeed: {
        type: 'string',
        oneOf: [
          { const: 'need-back', title: 'Zurück zur Übersicht' },
          { const: 'need-ask', title: 'Frage stellen' },
        ],
      },
    },
  },
};

describe('questionAskOf', () => {
  it('sends the question with the option that is not the way back, in a task’s bare choice', () => {
    const asked = questionAskOf(bareChoice, true)!;
    expect(asked.viaOption).toBe(true);
    expect(asked.answer('Wer?')).toEqual({ selectedNeed: 'need-ask', needInput: { message: 'Wer?' } });
    expect(questionAskOf(bareChoice)).toBeNull();
  });

  it('writes the question into the option form’s own text field', () => {
    const custom: PendingQuestion = {
      ...bareChoice,
      schema: {
        type: 'object',
        properties: {
          selectedNeed: {
            type: 'string',
            oneOf: [
              { const: 'need-back', title: 'Zurück', inputSchema: { type: 'object', properties: { back: { type: 'boolean' } } } },
              { const: 'need-ask', title: 'Weiter', inputSchema: { type: 'object', properties: { frage: { type: 'string', maxLength: 90 } } } },
            ],
          },
        },
      },
    };
    const asked = questionAskOf(custom, true)!;
    expect(asked.maxLength).toBe(90);
    expect(asked.answer('Wer?')).toEqual({ selectedNeed: 'need-ask', needInput: { frage: 'Wer?' } });
  });

  it('asks the question as the task’s `message` form on entry', () => {
    const asked = questionAskOf(ask({ message: { type: 'string', maxLength: 200 } }))!;
    expect(asked.maxLength).toBe(200);
    expect(asked.answer('Wer spricht am meisten?')).toEqual({ message: 'Wer spricht am meisten?' });
  });

  it('asks it through the option whose form takes a message, after an answer', () => {
    const asked = questionAskOf(analysisChoice)!;
    expect(asked.maxLength).toBe(200);
    expect(asked.answer('Und Kampagne 3?')).toEqual({ selectedNeed: 'need-ask', needInput: { message: 'Und Kampagne 3?' } });
  });

  it('is nothing while no question is asked for', () => {
    expect(questionAskOf(hubQuestion())).toBeNull();
    expect(questionAskOf(ask({ back: { type: 'boolean' } }))).toBeNull();
    expect(questionAskOf(null)).toBeNull();
  });
});

describe('recordingAskedBy', () => {
  const asking = (extra: Partial<PendingQuestion> = {}, field: Record<string, unknown> = { type: 'string' }): PendingQuestion => ({
    guid: 'browse-step',
    fieldKeys: ['selectedRecording'],
    required: ['selectedRecording'],
    schema: { type: 'object', properties: { selectedRecording: field } },
    ...extra,
  });

  it('is the pick so far: the prefill, else the field default', () => {
    expect(recordingAskedBy(asking({ prefill: { selectedRecording: ' rec-1 ' } }, { type: 'string', default: 'rec-2' }))).toBe('rec-1');
    expect(recordingAskedBy(asking({}, { type: 'string', default: 'rec-2' }))).toBe('rec-2');
  });

  it('is null with no pick yet, undefined when nothing asks for a recording', () => {
    expect(recordingAskedBy(asking())).toBeNull();
    expect(recordingAskedBy({ guid: 'x', fieldKeys: [], required: [], schema: { type: 'object', properties: {} } })).toBeUndefined();
    expect(recordingAskedBy(null)).toBeUndefined();
  });
});

describe('keptRecordingOf', () => {
  it('is the last human answer that carries selectedRecording', () => {
    expect(
      keptRecordingOf([
        { actorSymbolRef: 'human', line: '{"selectedRecording":"rec-1"}' },
        { actorSymbolRef: 'agent', line: '{"selectedRecording":"not-an-answer"}' },
        { actorSymbolRef: 'human', line: '{"selectedNeed":"need-play"}' },
        { actorSymbolRef: 'human', line: '{"selectedRecording":" rec-2 "}' },
        { actorSymbolRef: 'human', line: 'Zurück zur Übersicht' },
        { actorSymbolRef: 'human', line: '{broken' },
      ]),
    ).toBe('rec-2');
  });

  it('reads the answer out of the review envelope the session records', () => {
    const line = JSON.stringify({ kind: 'review', schema: { type: 'object' }, data: { selectedRecording: 'rec-3' } });
    expect(keptRecordingOf([{ actorSymbolRef: 'human', line }])).toBe('rec-3');
  });

  it('is null without one', () => {
    expect(keptRecordingOf([])).toBeNull();
    expect(keptRecordingOf([{ actorSymbolRef: 'human', line: '{"selectedRecording":""}' }])).toBeNull();
  });
});
