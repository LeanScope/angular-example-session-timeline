import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Step } from '../../../leanscope/agent-server.types';
import { DiscussionService } from './discussion.service';
import { HubViewState } from './hub-view';

/** One question asked about the recording and what the session answered (`null`: on its way). */
export interface AnalysisTurn {
  question: string;
  answer: string | null;
}

/** A question asked, and how many steps the session had when it was asked. */
interface Asked {
  question: string;
  from: number;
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
  /** A question can be asked now: the task takes one and nothing is on its way. */
  readonly canAsk = computed(() => !!this.hub.ask() && !this.waiting());
  /** The longest question the task takes (its schema's `maxLength`), else 200. */
  readonly maxLength = computed(() => this.hub.ask()?.maxLength ?? 200);

  constructor() {
    // The answers are about the recording picked: another one starts a new conversation.
    effect(() => {
      this.hub.pick();
      untracked(() => this.asked.set([]));
    });
  }

  /** Asks `text` about the recording; false when the session does not take it now. */
  async ask(text: string): Promise<boolean> {
    const question = text.trim();
    if (!question || !this.canAsk()) return false;
    const turn: Asked = { question, from: this.session.steps().length };
    this.asked.update((list) => [...list, turn]);
    const taken = await this.hub.askQuestion(question);
    if (!taken) this.asked.update((list) => list.filter((t) => t !== turn));
    return taken;
  }
}
