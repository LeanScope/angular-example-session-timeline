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
  private queueTimer: ReturnType<typeof setTimeout> | undefined;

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
  /**
   * A recording picked in the hub, waiting for the browse task to ask for it (`pickVia`).
   * Submitted as soon as it asks; given up when it does not ask in time.
   */
  private readonly queued = signal<string | null>(null);
  /**
   * Where the app moves the session in the background (`enter`): the task a control stands
   * for (▶ = play), or the hub. Walked one answer at a time; dropped once it runs, or in time.
   */
  private readonly target = signal<HubView | null>(null);
  private targetTimer: ReturnType<typeof setTimeout> | undefined;
  /** A recording can be picked now: browse asks for one, the hub offers browse, or a task can be left. */
  readonly canPick = computed(
    () => this.recordingAsked() !== undefined || !!this.browseOption() || this.canGoBack(),
  );
  /** Something is on its way: an answer, a switch, or a pick waiting for browse to ask. */
  readonly busy = computed(() => !!this._submitting() || this.switching() || !!this.queued());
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
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.queueTimer);
      clearTimeout(this.targetTimer);
    });
    // `enter`: one answer per question the session asks, until the target task runs. A pick on
    // its way goes first.
    effect(() => {
      const target = this.target();
      if (!target || this._submitting() || this.queued()) return;
      if (this.running() === target) {
        untracked(() => this.dropTarget());
        return;
      }
      const option = target === 'hub' ? undefined : this.optionFor(target);
      const leave = !option && this.running() !== 'hub' && this.canGoBack();
      if (!option && !leave) return;
      untracked(() => {
        void (option ? this.choose(option) : this.back()).then((taken) => {
          if (!taken && this.target() === target) this.dropTarget();
        });
      });
    });
    // A pick made anywhere in the hub walks the session to the browse task, one answer per
    // question it asks: `back` out of a running task, the hub's browse option, then the pick.
    effect(() => {
      const guid = this.queued();
      if (!guid || this._submitting()) return;
      const asked = this.recordingAsked() !== undefined;
      const browse = asked ? undefined : this.browseOption();
      const back = !asked && !browse && this.canGoBack();
      if (!asked && !browse && !back) return;
      untracked(() => {
        if (asked) {
          this.queued.set(null);
          clearTimeout(this.queueTimer);
          void this.pickRecording(guid);
          return;
        }
        const step = browse ? this.choose(browse) : this.back();
        void step.then((taken) => {
          if (taken || this.queued() !== guid) return;
          this.queued.set(null);
          clearTimeout(this.queueTimer);
          this.picked.set(null);
        });
      });
    });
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
   * Moves the session to `view` in the background, the way the app's controls imply it (▶ is
   * play): leaves a running task, then picks the hub's option. Nothing waits for it; given up
   * when the session does not get there in time.
   */
  enter(view: HubView): void {
    if (this.running() === view && !this.target()) return;
    this.target.set(view);
    clearTimeout(this.targetTimer);
    this.targetTimer = setTimeout(() => {
      if (this.target() !== view) return;
      console.info(`[hub] the session did not get to ${view} in time: left where it is`);
      this.dropTarget();
    }, SWITCH_TIMEOUT_MS * 3);
  }

  private dropTarget(): void {
    this.target.set(null);
    clearTimeout(this.targetTimer);
  }

  /**
   * Makes `guid` the session's recording from wherever the session is: answers browse right
   * away when it asks, else enters browse through the hub and answers it there. The pick counts
   * at once (`pick`); false when no way leads to browse now.
   */
  async pickVia(guid: string): Promise<boolean> {
    if (this.recordingAsked() !== undefined) return this.pickRecording(guid);
    // A session that is over takes no pick any more: the page offers to start it over.
    if (this._submitting() || this.sessionOver()) return false;
    this.dropTarget();
    const before = this.picked();
    this.picked.set(guid);
    this.queued.set(guid);
    this.armQueueTimer(guid, before);
    return true;
  }

  /** The session is over (ended, or lost its connection): nothing answers it any more. */
  private sessionOver(): boolean {
    const state = this.session.state();
    return state === 'ended' || state === 'error';
  }

  /**
   * Gives a queued pick up when the session does not get to browse in time. While the session
   * is still at work (an analysis answer can take a minute), the pick keeps waiting; when the
   * session is over, it is dropped quietly (the page says so and offers a restart).
   */
  private armQueueTimer(guid: string, before: string | null): void {
    clearTimeout(this.queueTimer);
    this.queueTimer = setTimeout(() => {
      if (this.queued() !== guid) return;
      const state = this.session.state();
      if (state === 'working' || state === 'connecting' || state === 'waiting') {
        console.info(`[hub] the session is still at work (${state}): the pick of ${guid} keeps waiting`);
        this.armQueueTimer(guid, before);
        return;
      }
      this.queued.set(null);
      this.picked.set(before);
      if (this.sessionOver()) {
        console.warn(`[hub] the session is over (${state}): the pick of ${guid} was not taken`);
        return;
      }
      const question = this.session.pendingQuestion();
      console.warn(
        `[hub] the pick of ${guid} found no way to browse: ${this.running()} runs and asks ` +
          `${question ? `${question.guid} (${question.fieldKeys.join(', ')})` : 'nothing'}`,
      );
      this._error.set('Die Sitzung hat die gewählte Aufnahme nicht übernommen. Bitte noch einmal wählen.');
    }, SWITCH_TIMEOUT_MS * 3);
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
