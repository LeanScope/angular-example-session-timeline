import type { Step } from '../../../leanscope/agent-server.types';

/** One question asked in the analysis, read from the session's steps, with its answer once it came. */
export interface AnalysisExchange {
  /** The guid of the human step that holds the question: the same in every window and after a reload. */
  id: string;
  /** The question as typed (without the recording's note). */
  question: string;
  /** The recording it was asked about (from its note), `null` when it names none. */
  recording: string | null;
  /** The session's answer (Markdown); `null` while none has come. */
  answer: string | null;
  /** The index of the question's (last) step in the steps. */
  at: number;
}

/** The field the analysis asks its question in. */
const MESSAGE_KEY = 'message';

/**
 * WORKAROUND (see `withRecording` in `analysis.ts`): the note a question carries to name its
 * recording, `\n\n(selectedRecording: <guid>)` at its end.
 */
const RECORDING_NOTE = /\n*\(selectedRecording: ([^)\s]+)\)\s*$/;

/** What `withRecording` appends to a question for `recording` (part of the same workaround). */
export function recordingNoteOf(recording: string): string {
  return `\n\n(selectedRecording: ${recording})`;
}

/** A question as sent, split into its text and the recording its note names. Pure. */
export function splitRecordingNote(text: string): { question: string; recording: string | null } {
  const match = RECORDING_NOTE.exec(text);
  return match
    ? { question: text.slice(0, match.index).trim(), recording: match[1] }
    : { question: text.trim(), recording: null };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * The question a human step's line holds, when it holds one: the `message` the analysis asks
 * for, sent as the field of its own form (`{"message":"…"}`) or as the form of an option of its
 * choice (`{"selectedNeed":"…","needInput":{"message":"…"}}`). Also read from the review shape
 * (`{"data":{…},"schema":{…}}`). `null` for every other answer. Pure.
 */
export function questionOfLine(line: string | null | undefined): string | null {
  return sentOfLine(line)?.text ?? null;
}

/** `questionOfLine`, and whether it went in with an option of a choice or as the field itself. */
function sentOfLine(line: string | null | undefined): { text: string; via: 'option' | 'field' } | null {
  const text = line?.trim();
  if (!text?.startsWith('{')) return null;
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return null;
  }
  if (isRecord(answer) && isRecord(answer['data']) && 'schema' in answer) answer = answer['data'];
  if (!isRecord(answer)) return null;
  const via = isRecord(answer['needInput']) ? 'option' : 'field';
  const message = (via === 'option' ? (answer['needInput'] as Record<string, unknown>) : answer)[MESSAGE_KEY];
  return typeof message === 'string' && message.trim() ? { text: message, via } : null;
}

/**
 * The first agent line from `from` on (before `to`) that is no form answer (JSON): the answer
 * to a question that went in before `from`. Human steps never count, and neither do the steps
 * in `known` (those that were there before the question went in: told apart by guid, not by
 * position, because a step taken out of the record later shifts every position after it).
 * `null` while none came. Pure.
 */
export function answerAfter(
  steps: readonly Pick<Step, 'guid' | 'actorSymbolRef' | 'line'>[],
  from: number,
  to: number = steps.length,
  known: ReadonlySet<string> = new Set(),
): string | null {
  for (const step of steps.slice(from, to)) {
    const line = step.line?.trim();
    if (step.actorSymbolRef === 'human' || !line || line.startsWith('{') || known.has(step.guid)) continue;
    return line;
  }
  return null;
}

/**
 * The analysis's questions and answers, read from the session's steps: the source of truth all
 * windows share, kept across a reload.
 *
 * A question is a human step whose line holds the `message` (`questionOfLine`); its answer is
 * the first agent line after it that is no form answer, before the next question. A text sent
 * with an option of the task's choice and then once more as the field itself is one question:
 * against an agent server older than 0.211.0 the option carries no form, the task invites and
 * asks for the text on its own, and only what follows the second is its answer. Oldest first.
 * Pure.
 */
export function analysisExchanges(
  steps: readonly Pick<Step, 'guid' | 'actorSymbolRef' | 'line'>[],
): AnalysisExchange[] {
  const asked: { id: string; sent: string; via: 'option' | 'field'; at: number }[] = [];
  steps.forEach((step, at) => {
    if (step.actorSymbolRef !== 'human') return;
    const sent = sentOfLine(step.line);
    if (!sent) return;
    const last = asked.at(-1);
    if (last?.via === 'option' && sent.via === 'field' && last.sent === sent.text) {
      last.at = at;
      last.via = 'field';
    } else asked.push({ id: step.guid, sent: sent.text, via: sent.via, at });
  });
  return asked.map(({ id, sent, at }, i) => ({
    id,
    ...splitRecordingNote(sent),
    answer: answerAfter(steps, at + 1, asked[i + 1]?.at),
    at,
  }));
}
