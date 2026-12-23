import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { AnswerPropertySchema } from '../../../leanscope/agent-server.types';
import { LeanScopeSessionBinding } from '../../../leanscope/binding/session-binding';
import { analysisExchanges, answerAfter, recordingNoteOf } from './analysis-exchanges';
import { QUESTION_SLOT, recordingOf } from './session-areas';

/** One question asked about the recording and what the session answered (`null`: on its way). */
export interface AnalysisTurn {
  /** The guid of the question's step; `SENDING` while it is still being handed over. */
  id: string;
  question: string;
  answer: string | null;
}

/** The id of the question that is being handed over and has no step of its own yet. */
export const SENDING = 'sending';

/** Where the answers hidden by "Verlauf leeren" are kept, per session. */
const HIDDEN_KEY = 'behavior-timeline.analysis.hidden.';

/**
 * WORKAROUND, to be removed: the 💬 step of 🔎 Aufnahme befragen does not see `selectedRecording`,
 * answered earlier in the session's 📂 task, so the question names the recording itself. Clean up
 * once the agent server shows a task's step the answers of earlier tasks in the same session (its
 * `answers` frame, 0.210.0, tells the app; the step's own context is what is still missing):
 * delete this, `recordingNoteOf` and its use in `AnalysisState` (send the question as typed).
 * The history then needs another way to tell which recording a question was about
 * (`analysisExchanges` reads it from this note).
 */
export function withRecording(question: string, recording: string | null): string {
  return recording ? `${question}${recordingNoteOf(recording)}` : question;
}

/** The example values a field's schema offers (JSON Schema `examples`, on it or on its items). Pure. */
export function examplesOf(field: AnswerPropertySchema | null | undefined): string[] {
  const raw = field?.['examples'] ?? field?.items?.['examples'];
  if (!Array.isArray(raw)) return [];
  const texts = raw.filter((e): e is string => typeof e === 'string').map((e) => e.trim());
  return [...new Set(texts.filter(Boolean))];
}

/** German labels for the tools of the repository's MCP, so the thinking card says what happens. */
const TOOL_LABELS: Readonly<Record<string, string>> = {
  query_graphql: 'Aufnahme durchsuchen',
  search_schema: 'Datenstruktur prüfen',
  get_platform_context: 'Kontext lesen',
  get_server_instructions: 'Kontext lesen',
  read_resource_file: 'Datei lesen',
};

/**
 * What a `tool_activity` beat says the session does: a known tool's label, else the tool's own
 * title, if it has one (the agent server falls back to the tool's name, which is no title).
 * `null` when there is nothing readable: a raw tool name never shows. Pure.
 */
export function activityLabel(tool?: string, title?: string): string | null {
  const known = tool ? TOOL_LABELS[tool] : undefined;
  if (known) return known;
  const own = title?.trim();
  return own && own !== tool ? own : null;
}

/**
 * The "Analyse" tab: questions about the recording shown, asked through the hub session's
 * 🔎 Aufnahme befragen task, and the session's qualitative answers (Markdown).
 *
 * A question is the value of the binding's `question` slot: setting it takes the session into
 * the analysis if need be and hands it over, however the task asks for it (its own form, or the
 * form of an option of its choice).
 *
 * The turns are read from the session's steps (`analysisExchanges`), so every window shows the
 * same and a reload keeps them; those of the recording picked are shown. "Verlauf leeren" only
 * hides them, kept per session in localStorage, and "Verlauf wiederherstellen" shows them again
 * until the next answer comes. The session itself is not touched.
 *
 * Provided by the page that shows the session, next to its session binding.
 */
@Injectable()
export class AnalysisState {
  private readonly binding = inject(LeanScopeSessionBinding);
  private readonly session = this.binding.session;
  private readonly slot = this.binding.slot(QUESTION_SLOT);
  /**
   * The question being handed over: its recording, how many questions the steps held when it
   * went, and the guids of the steps there when its text last went in (none of them is its
   * answer). By guid, not by count: a step the server takes out of the record afterwards (the
   * open prompt a move abandons) would shift the count past the answer.
   */
  private readonly sending = signal<{
    question: string;
    recording: string | null;
    known: number;
    before: ReadonlySet<string>;
  } | null>(null);
  private readonly hidden = signal<ReadonlySet<string>>(new Set());
  /** The ids "Verlauf leeren" hid last, for "Verlauf wiederherstellen". */
  private readonly cleared = signal<readonly string[] | null>(null);

  /** The recording the questions are about. */
  readonly recording = computed(() => recordingOf(this.binding));
  /** What the session does for the answer right now (a tool it runs), `null` when it says nothing. */
  readonly activity = signal<string | null>(null);

  private readonly exchanges = computed(() => analysisExchanges(this.session.steps()));
  /** The id of the latest question that has its answer. */
  private readonly lastAnswered = computed(() => [...this.exchanges()].reverse().find((e) => e.answer !== null)?.id ?? null);

  /** The questions asked about the recording picked and not hidden, with their answers so far. */
  readonly turns = computed<AnalysisTurn[]>(() => {
    const recording = this.recording();
    const hidden = this.hidden();
    const all = this.exchanges();
    const turns: AnalysisTurn[] = all
      .filter((e) => !hidden.has(e.id) && (!recording || !e.recording || e.recording === recording))
      .map(({ id, question, answer }) => ({ id, question, answer }));
    const sending = this.sending();
    if (!sending || sending.recording !== recording) return turns;
    // Until its step is there, the question on its way shows on its own.
    if (!all.slice(sending.known).some((e) => e.question === sending.question)) {
      return [...turns, { id: SENDING, question: sending.question, answer: null }];
    }
    // While it is still being handed over, nothing the session says answers it; once it is, only
    // what the session said after its text last went in (against a server older than 0.211.0
    // the text goes in twice, and what the task said in between is an invitation, no answer).
    const last = turns.at(-1);
    const mine = all.at(-1);
    if (last && mine && last.id === mine.id && mine.question === sending.question) {
      const answer = this.slot.handing() ? null : answerAfter(this.session.steps(), mine.at + 1, undefined, sending.before);
      turns[turns.length - 1] = { ...last, answer };
    }
    return turns;
  });
  /** A question is on its way, or its answer is. */
  readonly waiting = computed(() => this.slot.pending() || this.turns().at(-1)?.answer === null);
  /** A question can be asked now: the task takes one, and nothing (no move either) is on its way. */
  readonly canAsk = computed(() => this.slot.asked() && !this.waiting() && !this.binding.syncing());
  /** "Verlauf leeren" is offered: there are answers, none is on its way, and no undo is open. */
  readonly canClear = computed(() => this.turns().length > 0 && !this.waiting() && !this.cleared());
  /** "Verlauf wiederherstellen" is offered: answers were just hidden. */
  readonly canRestore = computed(() => !!this.cleared());
  /** The example questions the task's field offers (its schema's `examples`). */
  readonly examples = computed(() => examplesOf(this.slot.ask()?.field));
  /** The longest question the task takes (its schema's `maxLength`), else 200. */
  readonly maxLength = computed(() => {
    const asked = Number(this.slot.ask()?.field.maxLength);
    const max = Number.isFinite(asked) && asked > 0 ? asked : 200;
    const recording = this.recording();
    // WORKAROUND (see `withRecording`): the recording's note takes room from the question.
    return recording ? Math.max(1, max - recordingNoteOf(recording).length) : max;
  });

  private readonly storageKey = computed(() => {
    const token = this.session.session?.()?.sessionToken;
    return token ? `${HIDDEN_KEY}${token}` : null;
  });

  constructor() {
    // A new answer, or another recording: the undo is gone, and so is the last activity.
    let seen: string | undefined;
    effect(() => {
      const now = `${this.recording()}|${this.lastAnswered()}`;
      if (seen !== undefined && now !== seen) {
        untracked(() => {
          this.cleared.set(null);
          this.activity.set(null);
        });
      }
      seen = now;
    });

    // The hidden answers of this session: read once it is known, then kept with every change.
    let loaded: string | null = null;
    effect(() => {
      const key = this.storageKey();
      const hidden = this.hidden();
      if (!key) return;
      if (key !== loaded) {
        loaded = key;
        // Merged: what was hidden before the session was known stays hidden.
        untracked(() => this.hidden.set(new Set([...readHidden(key), ...hidden])));
        return;
      }
      writeHidden(key, hidden);
    });

    const stop = this.session.onFrame?.((frame) => {
      if (frame.event !== 'tool_activity') return;
      const beat = frame.data as { phase?: string; title?: string; toolName?: string } | null;
      if (beat?.phase === 'start') this.activity.set(activityLabel(beat.toolName, beat.title));
    });
    if (stop) inject(DestroyRef).onDestroy(stop);
  }

  /** Asks `text` about the recording; false when the session does not take it now. */
  async ask(text: string): Promise<boolean> {
    const question = text.trim();
    if (!question || !this.canAsk()) return false;
    const steps = () => new Set(untracked(() => this.session.steps()).map((s) => s.guid));
    let sending = { question, recording: this.recording(), known: this.exchanges().length, before: steps() };
    this.sending.set(sending);
    this.activity.set(null);
    // Each time the text goes in (twice against a server older than 0.211.0), its answer counts
    // from there.
    const sent = (_ask: unknown, value: unknown) => {
      if (this.sending() === sending) this.sending.set((sending = { ...sending, before: steps() }));
      return value;
    };
    // WORKAROUND (see `withRecording`): the question names the recording picked.
    const outcome = await this.slot.set(withRecording(question, this.recording()), sent);
    if (outcome !== 'taken' && this.sending() === sending) this.sending.set(null);
    return outcome === 'taken';
  }

  /** "Verlauf leeren": hides the answers shown (the session keeps them). */
  clear(): void {
    const ids = this.turns()
      .map((t) => t.id)
      .filter((id) => id !== SENDING);
    if (!ids.length) return;
    this.hidden.update((hidden) => new Set([...hidden, ...ids]));
    this.cleared.set(ids);
  }

  /** "Verlauf wiederherstellen": shows the answers hidden last again. */
  restore(): void {
    const ids = this.cleared();
    if (!ids) return;
    this.hidden.update((hidden) => new Set([...hidden].filter((id) => !ids.includes(id))));
    this.cleared.set(null);
  }
}

function readHidden(key: string): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeHidden(key: string, hidden: ReadonlySet<string>): void {
  try {
    if (hidden.size) localStorage.setItem(key, JSON.stringify([...hidden]));
    else localStorage.removeItem(key);
  } catch {
    // No storage: the history stays cleared until the page reloads.
  }
}
