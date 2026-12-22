import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Step } from '../../../leanscope/agent-server.types';
import { DiscussionService } from './discussion.service';
import { HubViewState } from './hub-view';

/** One question asked about the recording and what the session answered (`null`: on its way). */
export interface AnalysisTurn {
  question: string;
  answer: string | null;
}

/**
 * A question asked, and how many steps the session had when it went in. `viaOption`: it went
 * in with the option of the task's own choice, so the session may still ask for its text alone.
 */
interface Asked {
  question: string;
  from: number;
  viaOption: boolean;
}

/**
 * The answer to a question asked when the session had `from` steps: the first agent step after
 * that, with a line that is no form answer (JSON). `null` while none has come. Pure.
 */
export function answerAfter(steps: readonly Pick<Step, 'actorSymbolRef' | 'line'>[], from: number): string | null {
  for (const step of steps.slice(from)) {
    const line = step.line?.trim();
    if (step.actorSymbolRef === 'human' || !line || line.startsWith('{')) continue;
    return line;
  }
  return null;
}

/**
 * WORKAROUND, to be removed: the 💬 step of 🔎 Aufnahme befragen does not see `selectedRecording`,
 * answered earlier in the session's 📂 task, so the question names the recording itself. Clean up
 * once the agent server shows a task's step the answers of earlier tasks in the same session:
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
 * The turns live here, not in the session's history: they are this page's conversation about
 * the recording picked, cleared when another one is picked. Each answer is read from the
 * session's steps as they come in, so it shows as soon as the session says it.
 *
 * Provided by the page that shows the session, next to `HubViewState`.
 */
@Injectable()
export class AnalysisState {
  private readonly hub = inject(HubViewState);
  private readonly session = inject(DiscussionService).session;
  private readonly asked = signal<readonly Asked[]>([]);

  /** The questions asked about the recording picked, with their answers so far. */
  readonly turns = computed<AnalysisTurn[]>(() => {
    const steps = this.session.steps();
    return this.asked().map(({ question, from }) => ({ question, answer: answerAfter(steps, from) }));
  });
  /** A question is on its way, or its answer is. */
  readonly waiting = computed(() => !!this.hub.submitting() || this.turns().at(-1)?.answer === null);
  /** A question can be asked now: the task takes one, and nothing (no move either) is on its way. */
  readonly canAsk = computed(() => !!this.hub.ask() && !this.waiting() && !this.hub.syncing());
  /** The longest question the task takes (its schema's `maxLength`), else 200. */
  readonly maxLength = computed(() => {
    const max = this.hub.ask()?.maxLength ?? 200;
    const recording = this.hub.pick();
    // WORKAROUND (see `withRecording`): the recording's note takes room from the question.
    return recording ? Math.max(1, max - recordingNoteOf(recording).length) : max;
  });

  constructor() {
    // The answers are about the recording picked: another one starts a new conversation.
    let shownPick: string | null | undefined;
    effect(() => {
      const pick = this.hub.pick();
      if (shownPick !== undefined && pick !== shownPick) untracked(() => this.asked.set([]));
      shownPick = pick;
    });
    // A question that went in with an option, while the session asks for its text on its own
    // before it answers: the text goes in (again), and its answer counts from there.
    effect(() => {
      const ask = this.hub.ask();
      const last = this.asked().at(-1);
      if (!last?.viaOption || !ask || ask.viaOption || this.hub.submitting()) return;
      if (this.turns().at(-1)?.answer !== null) return;
      untracked(() => void this.send(last.question, ask.viaOption === true, last));
    });
    // What the analysis asks, as the server sends it: read off here when the tab cannot answer.
    effect(() => {
      const pending = this.session.pendingQuestion();
      if (this.hub.running() !== 'analysis' || !pending) return;
      const known = !!this.hub.ask() || this.hub.canGoBack();
      console.info(`[analysis] the session asks (${known ? 'understood' : 'NOT understood'}):`, JSON.stringify(pending.schema));
    });
  }

  /** Asks `text` about the recording; false when the session does not take it now. */
  async ask(text: string): Promise<boolean> {
    const question = text.trim();
    const ask = this.hub.ask();
    if (!question || !ask || !this.canAsk()) return false;
    return this.send(question, ask.viaOption === true);
  }

  /** Sends `question`, as a new turn or in place of `replacing`; drops it when not taken. */
  private async send(question: string, viaOption: boolean, replacing?: Asked): Promise<boolean> {
    const turn: Asked = { question, from: this.session.steps().length, viaOption };
    this.asked.update((list) => (replacing ? list.map((t) => (t === replacing ? turn : t)) : [...list, turn]));
    // WORKAROUND (see `withRecording`): the question names the recording picked.
    const taken = await this.hub.askQuestion(withRecording(question, this.hub.pick()));
    if (!taken) this.asked.update((list) => list.filter((t) => t !== turn));
    return taken;
  }
}
