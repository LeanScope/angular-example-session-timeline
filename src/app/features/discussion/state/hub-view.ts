import { DestroyRef, Injectable, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import type { ChoreoStackFrame } from '../../../leanscope/agent-server.types';
import type { LeanScopeSessionService } from '../../../leanscope/leanscope-session.service';
import { DiscussionService } from './discussion.service';
import {
  HUB_CHOICE_FIELD,
  RECORDING_FIELD,
  backAnswerOf,
  hubChoiceOf,
  keptRecordingOf,
  questionAskOf,
  recordingAskedBy,
  viewHintOf,
  type HubOption,
} from '../model/hub-choice';

/**
 * What the recordings app shows of its one hub session:
 * - `browse`: pick a released recording (🎧 hub → 📂 Aufnahme wählen),
 * - `play`: listen to it (▶️ Aufnahme abspielen),
 * - `comment`: comment its phrases (🗒️ Aufnahme kommentieren),
 * - `analysis`: ask questions about it (🔎 Aufnahme befragen, the "Analyse" tab),
 * - `hub`: the hub itself asks what to do next.
 */
export type HubView = 'browse' | 'play' | 'comment' | 'analysis' | 'hub';

/**
 * The hub's tasks by the `customId` of their choreo: the refs the agent server itself writes on
 * the URL (`choreo=`). Matched by customId, never by guid, so no repository guid lives in code.
 */
export const HUB_TASKS: Readonly<Record<string, Exclude<HubView, 'hub'>>> = {
  'pick-recording': 'browse',
  'play-recording': 'play',
  'comment-recording': 'comment',
  'ask-recording': 'analysis',
};

/** How long an optimistic switch waits for its `choreo` frame (a switch takes 4–6 s). */
export const SWITCH_TIMEOUT_MS = 15_000;
/**
 * How long a destination waits while the session asks something that offers no way towards it.
 * Short: what the session asks is the server's word, so waiting longer changes nothing.
 */
export const STUCK_TIMEOUT_MS = 5_000;
/** The most answers one destination may cost (back, a bare way back, the hub's option, the pick). */
export const MAX_ANSWERS = 6;

/**
 * Where the page wants the session to be: a task (or the hub), or a recording to be picked (then
 * `view` is `browse`, the task that takes it). One at a time: the last one asked for wins.
 */
export interface HubDestination {
  readonly view: HubView;
  readonly recording?: string;
}

/** A destination the session did not get to: what to tell the user, and what to try again. */
export interface HubStuck {
  readonly message: string;
  readonly wanted: HubDestination;
}

/** How a view reads in a sentence ("Die Sitzung ist noch in …"). */
const VIEW_PLACE: Readonly<Record<HubView, string>> = {
  hub: 'der Übersicht',
  browse: 'der Aufnahmewahl',
  play: 'der Wiedergabe',
  comment: 'den Kommentaren',
  analysis: 'der Analyse',
};

/** What the walk does next for a destination. */
type Walk =
  | { kind: 'arrived' }
  /** A switch is on its way, or the session works: nothing to send, nothing wrong. */
  | { kind: 'wait' }
  | { kind: 'answer'; send: () => Promise<boolean> }
  /** The session asks, and nothing it asks leads towards the destination. */
  | { kind: 'blocked' };

/**
 * The view a session's choreo stack stands for: the last frame's task, `hub` when the root runs
 * alone (or a task this app does not know runs), `null` before the first `choreo` frame. Pure.
 */
export function viewOf(stack: readonly ChoreoStackFrame[]): HubView | null {
  const top = stack.at(-1);
  if (!top) return null;
  if (stack.length === 1) return 'hub';
  const task = HUB_TASKS[top.scenarioCustomId?.trim() ?? ''];
  if (task) return task;
  console.warn(
    `[hub] the running choreo ${top.scenarioCustomId || top.scenarioGuid} is no task this app knows ` +
      `(${Object.keys(HUB_TASKS).join(', ')}): showing the hub`,
  );
  return 'hub';
}

/**
 * The hub view, derived from the session's latest `choreo` frame, never from the URL and never
 * accumulated: the server sends the whole stack each time. A switch the user asked for shows at
 * once (`expect`) and gives way to the next frame, or to the stack again after
 * `SWITCH_TIMEOUT_MS` when no frame comes (the server refused it and asks again).
 *
 * Switching is answering the session: `choose()` answers the hub's question, `back()` the task's
 * `back` facet. Nothing else moves the session from one task to another.
 *
 * The page's controls never answer directly: they name a destination (`enter`, `pickVia`), and
 * the session is walked there one answer per question it asks. There is one destination at a
 * time, the last one asked for; while it is on its way the page says so (`syncing`, `shown`),
 * and when the session does not get there, `stuck` says where it still is. Never dropped silently.
 *
 * Provided by the page that shows the session.
 */
@Injectable()
export class HubViewState {
  /**
   * The page's session (`DiscussionService.session`, a child instance of its own), never the
   * root `LeanScopeSessionService`, which follows no session here.
   */
  private readonly session: LeanScopeSessionService = inject(DiscussionService).session;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** The switch asked for; the next `choreo` frame resets it. */
  private readonly pending = linkedSignal<readonly ChoreoStackFrame[], HubView | null>({
    source: this.session.choreoStack,
    computation: () => null,
  });

  /** What the session runs, as a view; `null` before the first `choreo` frame. */
  readonly running = computed(() => viewOf(this.session.choreoStack()));
  /** What to show: the switch on its way, else what runs. */
  readonly view = computed<HubView | null>(() => this.pending() ?? this.running());
  /** A switch is on its way (shown already, not yet confirmed by the session). */
  readonly switching = computed(() => this.pending() !== null && this.pending() !== this.running());

  /** The hub's question while it asks, with its options as the server offers them right now. */
  readonly choice = computed(() =>
    // While the analysis runs, its "another question, or back?" is its own, never the hub's.
    this.running() === 'analysis' ? null : hubChoiceOf(this.session.pendingQuestion()),
  );
  /** The analysis runs: its own choice may offer its ways on as bare options. */
  private readonly inTaskChoice = computed(() => this.running() === 'analysis');
  /** The running task can be left: it asks its `back` facet. */
  readonly canGoBack = computed(() => backAnswerOf(this.session.pendingQuestion(), this.inTaskChoice()) !== null);
  /**
   * The browse task asks for a recording: the one picked so far (`null`: none yet); `undefined`
   * while nothing asks for one.
   */
  readonly recordingAsked = computed(() => recordingAskedBy(this.session.pendingQuestion()));
  /** The recording picked in this page, until the session has it (or refused it). */
  private readonly picked = signal<string | null>(null);
  /**
   * The session's recording: picked here, else asked with a prefill, else the last answer in
   * the session's steps (a resumed session keeps it). `null`: none yet.
   */
  readonly pick = computed(
    () => this.picked() || this.recordingAsked() || keptRecordingOf(this.session.steps()) || null,
  );
  /** Where the page wants the session (`enter`, `pickVia`); `null` once it is there, or given up. */
  private readonly _wanted = signal<HubDestination | null>(null);
  readonly wanted = this._wanted.asReadonly();
  /** The session is on its way to where the page already points: say so, and take no answers. */
  readonly syncing = computed(() => this._wanted() !== null);
  /** What the page shows: where the session is wanted, else `view`. */
  readonly shown = computed<HubView | null>(() => (this.view() === null ? null : this._wanted()?.view ?? this.view()));
  /** The session's pick before the one on its way, to go back to when that one is not taken. */
  private pickBefore: string | null = null;
  /** The answers the destination on its way has cost so far. */
  private answers = 0;
  /** The destination the session did not get to; the next `choreo` frame, or a new one, clears it. */
  private readonly _stuck = linkedSignal<readonly ChoreoStackFrame[], HubStuck | null>({
    source: this.session.choreoStack,
    computation: () => null,
  });
  readonly stuck = this._stuck.asReadonly();
  /** A recording can be picked now: browse asks for one, the hub offers browse, or a task can be left. */
  readonly canPick = computed(
    () => this.recordingAsked() !== undefined || !!this.browseOption() || this.canGoBack(),
  );
  /** Something is on its way: an answer, a switch, or a destination the session walks to. */
  readonly busy = computed(() => !!this._submitting() || this.switching() || this.syncing());
  /** The analysis takes a question about the recording now; `null` while it does not. */
  readonly ask = computed(() => questionAskOf(this.session.pendingQuestion(), this.inTaskChoice()));
  /** The pending question is one this app answers itself (hub choice, recording, back, a question). */
  readonly answersHere = computed(
    () => !!this.choice() || this.recordingAsked() !== undefined || this.canGoBack() || !!this.ask(),
  );
  private readonly _submitting = signal<string | null>(null);
  /** The option (`selectedNeed`), or `back`, being submitted. */
  readonly submitting = this._submitting.asReadonly();
  private readonly _error = signal<string | null>(null);
  /** Why the last switch was not taken. */
  readonly error = this._error.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // The walk: one answer per question the session asks, until it is where the page wants it.
    // While the session asks something that leads nowhere, the destination is given up in time.
    effect((onCleanup) => {
      const wanted = this._wanted();
      if (!wanted || this._submitting() || this.stepping()) return;
      if (this.sessionOver()) {
        // Nothing answers any more: the page says so itself and offers to start over.
        untracked(() => this.drop(wanted));
        return;
      }
      const walk = this.walkTo(wanted);
      if (walk.kind === 'wait') return;
      if (walk.kind === 'arrived') {
        untracked(() => this.clearWanted());
        return;
      }
      if (walk.kind === 'blocked') {
        const timer = setTimeout(() => this.giveUp(wanted), STUCK_TIMEOUT_MS);
        onCleanup(() => clearTimeout(timer));
        return;
      }
      untracked(() => {
        if (++this.answers > MAX_ANSWERS) return this.giveUp(wanted);
        // The walk goes on only once this answer's outcome is dealt with.
        this.stepping.set(true);
        void walk
          .send()
          .then((taken) => {
            if (this._wanted() !== wanted) return;
            if (!taken) this.giveUp(wanted, this._error());
            // The pick is the last answer of its walk: the session has it now.
            else if (wanted.recording && this.sentPick === wanted) this.clearWanted();
          })
          .finally(() => this.stepping.set(false));
      });
    });
  }

  /** An answer of the walk is out, and what follows from it is not settled yet. */
  private readonly stepping = signal(false);
  /** The destination whose recording went to the session (its walk ends when that is taken). */
  private sentPick: HubDestination | null = null;

  /** The next thing to do for `wanted`, from what the session runs and asks right now. */
  private walkTo(wanted: HubDestination): Walk {
    const asking = this.session.state() === 'asking';
    if (wanted.recording) {
      const guid = wanted.recording;
      if (this.recordingAsked() !== undefined) {
        return {
          kind: 'answer',
          send: () => {
            this.sentPick = wanted;
            return this.pickRecording(guid);
          },
        };
      }
      const browse = this.browseOption();
      if (browse) return { kind: 'answer', send: () => this.choose(browse) };
    } else {
      if (this.running() === wanted.view) return this.switching() ? { kind: 'wait' } : { kind: 'arrived' };
      const option = wanted.view === 'hub' ? undefined : this.optionFor(wanted.view);
      if (option) return { kind: 'answer', send: () => this.choose(option) };
    }
    if (this.running() !== 'hub' && this.canGoBack()) return { kind: 'answer', send: () => this.back() };
    return asking ? { kind: 'blocked' } : { kind: 'wait' };
  }

  /** The hub's enabled option that leads to the browse task, if it asks now. */
  private browseOption(): HubOption | undefined {
    return this.optionFor('browse');
  }

  /** The hub's enabled option that leads to `view`, if the hub asks now. */
  private optionFor(view: Exclude<HubView, 'hub'>): HubOption | undefined {
    return this.choice()?.options.find((o) => !o.disabled && viewHintOf(o) === view);
  }

  /**
   * Makes `view` the session's destination, the way the app's controls imply it (▶ is play, the
   * "Analyse" tab is the analysis): the session leaves a running task, then takes the hub's
   * option. It replaces a destination still on its way. `syncing` while it lasts, `stuck` when
   * the session does not get there.
   */
  enter(view: HubView): void {
    if (this.running() === view && !this._wanted() && !this.switching()) return;
    this.head({ view });
  }

  /**
   * Makes `guid` the session's recording from wherever the session is: answers browse when it
   * asks, else leaves a running task and enters browse through the hub first. The pick counts at
   * once (`pick`); false when the session is over.
   */
  pickVia(guid: string): boolean {
    // A session that is over takes no pick any more: the page offers to start it over.
    if (this.sessionOver()) return false;
    this.head({ view: 'browse', recording: guid });
    return true;
  }

  /** Tries the destination the session did not get to once more. */
  retry(): void {
    const stuck = this._stuck();
    if (stuck && !this.sessionOver()) this.head(stuck.wanted);
  }

  /** The user has read why the session is not where they wanted it. */
  dismissStuck(): void {
    this._stuck.set(null);
  }

  /** Replaces the destination: the last one asked for wins. */
  private head(wanted: HubDestination): void {
    const before = this._wanted();
    // A pick still on its way is taken back; the session's own pick counts again.
    if (before?.recording) this.picked.set(this.pickBefore);
    if (wanted.recording) {
      this.pickBefore = this.picked();
      this.picked.set(wanted.recording);
    }
    this.answers = 0;
    this._stuck.set(null);
    this._error.set(null);
    this._wanted.set(wanted);
  }

  private clearWanted(): void {
    this._wanted.set(null);
    this.answers = 0;
  }

  /** Lets `wanted` go without a word (the session is over): the page shows what runs again. */
  private drop(wanted: HubDestination): void {
    if (this._wanted() !== wanted) return;
    if (wanted.recording && this.sentPick !== wanted) this.picked.set(this.pickBefore);
    this.pending.set(null);
    this.clearWanted();
    console.warn(`[hub] the session is over (${this.session.state()}): it did not get to ${describe(wanted)}`);
  }

  /** The session did not get to `wanted`: back to what runs, and say so. */
  private giveUp(wanted: HubDestination, why?: string | null): void {
    if (this._wanted() !== wanted) return;
    if (wanted.recording) this.picked.set(this.pickBefore);
    this.pending.set(null);
    this.clearWanted();
    const running = this.running();
    const question = this.session.pendingQuestion();
    console.warn(
      `[hub] the session did not get to ${describe(wanted)}: ${running} runs and asks ` +
        `${question ? `${question.guid} (${question.fieldKeys.join(', ')})` : 'nothing'}` +
        `${why ? ` (${why})` : ''}`,
    );
    const where = running ? `Die Sitzung ist noch in ${VIEW_PLACE[running]}` : 'Die Sitzung ist nicht gefolgt';
    this._stuck.set({
      wanted,
      message: wanted.recording
        ? `${where} und hat die gewählte Aufnahme nicht übernommen.`
        : `${where} und hat den Wechsel nicht übernommen.`,
    });
  }

  /** The session is over (ended, or lost its connection): nothing answers it any more. */
  private sessionOver(): boolean {
    const state = this.session.state();
    return state === 'ended' || state === 'error';
  }

  /**
   * Answers the hub with `option`: the session enters that task. A disabled option is never
   * submitted. The view switches at once when the option's title says where it leads.
   */
  async choose(option: HubOption): Promise<boolean> {
    if (option.disabled || this._submitting() || !this.choice()) return false;
    const hint = viewHintOf(option);
    return this.answer(option.value, { [HUB_CHOICE_FIELD]: option.value }, hint);
  }

  /**
   * Heads for the browse task: picks the hub's option that leads there, or leaves the running
   * task first (the hub then asks). False when neither is possible right now.
   */
  async browse(): Promise<boolean> {
    const option = this.browseOption();
    if (option) return this.choose(option);
    if (this.view() !== 'browse' && this.canGoBack()) return this.back();
    return false;
  }

  /** Leaves the running task for the hub, by answering its `back` facet. */
  async back(): Promise<boolean> {
    const answer = backAnswerOf(this.session.pendingQuestion(), this.inTaskChoice());
    if (!answer || this._submitting()) return false;
    return this.answer('back', answer, 'hub');
  }

  /** Asks the analysis `text` about the recording; false when it takes no question now. */
  async askQuestion(text: string): Promise<boolean> {
    const ask = this.ask();
    const question = text.trim();
    if (!ask || !question || this._submitting()) return false;
    return this.answer('question', ask.answer(question), null);
  }

  /** Answers the browse task with the recording `guid`; false when it asks for none. */
  async pickRecording(guid: string): Promise<boolean> {
    if (this.recordingAsked() === undefined || this._submitting()) return false;
    const before = this.picked() === guid ? null : this.picked();
    this.picked.set(guid);
    const taken = await this.answer(guid, { [RECORDING_FIELD]: guid }, null);
    if (!taken) this.picked.set(before);
    return taken;
  }

  private async answer(what: string, value: Record<string, unknown>, hint: HubView | null): Promise<boolean> {
    this._error.set(null);
    this._submitting.set(what);
    if (hint) this.expect(hint);
    try {
      const taken = await this.session.submit(value);
      if (!taken) {
        this.pending.set(null);
        this._error.set(this.session.error() ?? 'Die Auswahl wurde nicht angenommen.');
      }
      return taken;
    } finally {
      this._submitting.set(null);
    }
  }

  /** Shows `view` now, ahead of the session's `choreo` frame that confirms it. */
  expect(view: HubView): void {
    this.pending.set(view);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.pending() === view) {
        console.info(`[hub] no choreo frame confirmed the switch to ${view}: back to what runs`);
        this.pending.set(null);
      }
    }, SWITCH_TIMEOUT_MS);
  }
}

function describe(wanted: HubDestination): string {
  return wanted.recording ? `the pick of ${wanted.recording}` : wanted.view;
}
