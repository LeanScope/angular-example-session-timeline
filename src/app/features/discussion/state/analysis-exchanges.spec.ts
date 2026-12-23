import { analysisExchanges, answerAfter, questionOfLine, splitRecordingNote } from './analysis-exchanges';

let n = 0;
const human = (line: string) => ({ guid: `h${++n}`, actorSymbolRef: 'human', line });
const agent = (line: string) => ({ guid: `a${++n}`, actorSymbolRef: 'agent-1', line });
const note = (recording: string) => `\n\n(selectedRecording: ${recording})`;
const field = (text: string) => JSON.stringify({ message: text });
const option = (text: string) => JSON.stringify({ selectedNeed: 'need-ask', needInput: { message: text } });

describe('answerAfter', () => {
  it('is the first agent line after the question, never a form answer', () => {
    const steps = [agent('Was möchtest du wissen?'), human('{"message":"Wer?"}'), agent('{"kind":"review"}'), agent('**Maren** spricht viel.')];
    expect(answerAfter(steps, 1)).toBe('**Maren** spricht viel.');
  });

  it('still is that answer once the session waits on its next question (a human step with no line)', () => {
    const steps = [human('{"selectedNeed":"need-ask"}'), agent('**Maren** spricht viel.'), human('')];
    expect(answerAfter(steps, 1)).toBe('**Maren** spricht viel.');
  });

  it('skips the steps that were there before the question went in, by guid', () => {
    const before = agent('Was möchtest du wissen?');
    const steps = [human('{"message":"Wer?"}'), before, agent('**Maren** spricht viel.')];
    expect(answerAfter(steps, 1, undefined, new Set([before.guid]))).toBe('**Maren** spricht viel.');
  });

  it('is null while no answer has come', () => {
    expect(answerAfter([agent('Hallo'), human('{"message":"Wer?"}')], 2)).toBeNull();
  });
});

describe('questionOfLine', () => {
  it('reads the message of the field, of an option’s form and of the review shape', () => {
    expect(questionOfLine(field('Wer?'))).toBe('Wer?');
    expect(questionOfLine(option('Wer?'))).toBe('Wer?');
    expect(questionOfLine(JSON.stringify({ data: { message: 'Wer?' }, schema: {} }))).toBe('Wer?');
  });

  it('is null for every other answer', () => {
    expect(questionOfLine('{"selectedNeed":"need-ask"}')).toBeNull();
    expect(questionOfLine('{"selectedRecording":"rec-1"}')).toBeNull();
    expect(questionOfLine('Hallo')).toBeNull();
    expect(questionOfLine('')).toBeNull();
    expect(questionOfLine('{"message":"  "}')).toBeNull();
  });
});

describe('splitRecordingNote (workaround)', () => {
  it('splits the note off, and leaves a question without one alone', () => {
    expect(splitRecordingNote(`Wer?${note('rec-1')}`)).toEqual({ question: 'Wer?', recording: 'rec-1' });
    expect(splitRecordingNote('Wer?')).toEqual({ question: 'Wer?', recording: null });
  });
});

describe('analysisExchanges', () => {
  it('reads each question with its answer and recording, oldest first', () => {
    const q1 = human(field(`Wer?${note('rec-1')}`));
    const q2 = human(option(`Und Karl?${note('rec-2')}`));
    const steps = [
      human('{"selectedRecording":"rec-1"}'),
      agent('Was möchtest du wissen?'),
      q1,
      agent('{"kind":"review"}'),
      agent('**Maren**.'),
      q2,
      agent('Karl schweigt.'),
      human(''),
    ];
    expect(analysisExchanges(steps)).toEqual([
      { id: q1.guid, question: 'Wer?', recording: 'rec-1', answer: '**Maren**.', at: 2 },
      { id: q2.guid, question: 'Und Karl?', recording: 'rec-2', answer: 'Karl schweigt.', at: 5 },
    ]);
  });

  it('has no answer for a question whose answer has not come, and never the next one’s', () => {
    const q1 = human(field('Wer?'));
    const q2 = human(field('Und Karl?'));
    expect(analysisExchanges([q1, q2, agent('Karl schweigt.')])).toEqual([
      { id: q1.guid, question: 'Wer?', recording: null, answer: null, at: 0 },
      { id: q2.guid, question: 'Und Karl?', recording: null, answer: 'Karl schweigt.', at: 1 },
    ]);
  });

  it('takes a text sent with an option and then as the field for one question (server older than 0.211.0)', () => {
    const first = human(option('Wer?'));
    const steps = [first, agent('Stell gerne eine Frage.'), human(field('Wer?')), agent('**Maren**.')];
    expect(analysisExchanges(steps)).toEqual([{ id: first.guid, question: 'Wer?', recording: null, answer: '**Maren**.', at: 2 }]);
  });

  it('keeps the same question asked twice as two', () => {
    const steps = [human(field('Wer?')), agent('**Maren**.'), human(field('Wer?')), agent('Noch einmal: **Maren**.')];
    expect(analysisExchanges(steps).map((e) => e.answer)).toEqual(['**Maren**.', 'Noch einmal: **Maren**.']);
  });
});
