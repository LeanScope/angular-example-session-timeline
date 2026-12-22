import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Step } from '../../../leanscope/agent-server.types';
import { LeanScopeSessionBinding } from '../../../leanscope/binding/session-binding';
import { QUESTION_SLOT, recordingOf } from './session-areas';

/** One question asked about the recording and what the session answered (`null`: on its way). */
export interface AnalysisTurn {
  question: string;
  answer: string | null;
}

/** A question asked, and how many steps the session had when it went in. */
interface Asked {
  question: string;
  from: number;
}

/**
 * The answer to a question that went in when the session had `from` steps: the first agent step
 * from there with a line that is no form answer (JSON), before the next question went in (`to`).
 * Human steps never count: the session lists the question it waits on as one, also the one it
 * asks after the answer. `null` while none has come. Pure.
 */
export function answerAfter(
  steps: readonly Pick<Step, 'actorSymbolRef' | 'line'>[],
  from: number,
  to: number = steps.length,
): string | null {
  for (const step of steps.slice(from, to)) {
    const line = step.line?.trim();
    if (step.actorSymbolRef === 'human' || !line || line.startsWith('{')) continue;
    return line;
  }
  return null;
}

/**
 * WORKAROUND, to be removed: the 💬 step of 🔎 Aufnahme befragen does not see `selectedRecording`,
 * answered earlier in the session's 📂 task, so the question names the recording itself. Clean up
 * once the agent server shows a task's step the answers of earlier tasks in the same session (its
 * `answers` frame, 0.210.0, tells the app; the step's own context is what is still missing):
 * delete this, `recordingNoteOf` and its use in `AnalysisState` (send the question as typed).
 */
export function withRecording(question: string, recording: string | null): string {
  return recording ? `${question}${recordingNoteOf(recording)}` : question;
}

/** What `withRecording` appends to a question (part of the same workaround). */
function recordingNoteOf(recording: string): string {
  return `\n\n(selectedRecording: ${recording})`;
}

/**
 * The "Analyse" tab: questions about the recording shown, asked through the hub session's
 * 🔎 Aufnahme befragen task, and the session's qualitative answers (Markdown).
 *
 * A question is the value of the binding's `question` slot: setting it takes the session into
 * the analysis if need be and hands it over, however the task asks for it (its own form, or the
 * form of an option of its choice).
 *
 * The turns live here, not in the session's history: they are this page's conversation about
 * the recording picked, cleared when another one is picked. Each answer is read from the
 * session's steps as they come in, so it shows as soon as the session says it.
 *
 * Provided by the page that shows the session, next to its session binding.
 */
@Injectable()
export class AnalysisState {
  private readonly binding = inject(LeanScopeSessionBinding);
  private readonly session = this.binding.session;
  private readonly slot = this.binding.slot(QUESTION_SLOT);
  private readonly asked = signal<readonly Asked[]>([]);
  /** The recording the questions are about. */
  readonly recording = computed(() => recordingOf(this.binding));

  /** The questions asked about the recording picked, with their answers so far. */
  readonly turns = computed<AnalysisTurn[]>(() => {
    const steps = this.session.steps();
    // While the last question is still being handed over, nothing the session says answers it.
    const handing = this.slot.handing();
    return this.asked().map(({ question, from }, i, all) => ({
      question,
      answer: handing && i === all.length - 1 ? null : answerAfter(steps, from, all[i + 1]?.from),
    }));
  });
  /** A question is on its way, or its answer is. */
  readonly waiting = computed(() => this.slot.pending() || this.turns().at(-1)?.answer === null);
  /** A question can be asked now: the task takes one, and nothing (no move either) is on its way. */
  readonly canAsk = computed(() => this.slot.asked() && !this.waiting() && !this.binding.syncing());
  /** The longest question the task takes (its schema's `maxLength`), else 200. */
  readonly maxLength = computed(() => {
    const asked = Number(this.slot.ask()?.field.maxLength);
    const max = Number.isFinite(asked) && asked > 0 ? asked : 200;
    const recording = this.recording();
    // WORKAROUND (see `withRecording`): the recording's note takes room from the question.
    return recording ? Math.max(1, max - recordingNoteOf(recording).length) : max;
  });

  constructor() {
    // The answers are about the recording picked: another one starts a new conversation.
    let shown: string | null | undefined;
    effect(() => {
      const recording = this.recording();
      if (shown !== undefined && recording !== shown) untracked(() => this.asked.set([]));
      shown = recording;
    });
  }

  /** Asks `text` about the recording; false when the session does not take it now. */
  async ask(text: string): Promise<boolean> {
    const question = text.trim();
    if (!question || !this.canAsk()) return false;
    let turn: Asked = { question, from: this.session.steps().length };
    this.asked.update((list) => [...list, turn]);
    // Each time the text goes in (twice against a server older than 0.211.0: with an option of
    // the task's choice, then as the text the task asks for), its answer counts from there: what
    // the task said before it asked is no answer.
    const sending = (_ask: unknown, value: unknown) => {
      const sent: Asked = { question, from: untracked(() => this.session.steps().length) };
      const before = turn;
      turn = sent;
      this.asked.update((list) => list.map((t) => (t === before ? sent : t)));
      return value;
    };
    // WORKAROUND (see `withRecording`): the question names the recording picked.
    const outcome = await this.slot.set(withRecording(question, this.recording()), sending);
    if (outcome !== 'taken') this.asked.update((list) => list.filter((t) => t !== turn));
    return outcome === 'taken';
  }
}
