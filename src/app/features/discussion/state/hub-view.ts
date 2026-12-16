import { DestroyRef, Injectable, computed, inject, linkedSignal } from '@angular/core';
import type { ChoreoStackFrame } from '../../../leanscope/agent-server.types';
import { LeanScopeSessionService } from '../../../leanscope/leanscope-session.service';

/**
 * What the recordings app shows of its one hub session:
 * - `browse`: pick a released recording (🎧 hub → 📂 Aufnahme wählen),
 * - `play`: listen to it (▶️ Aufnahme abspielen),
 * - `comment`: comment its phrases (🗒️ Aufnahme kommentieren),
 * - `hub`: the hub itself asks what to do next.
 */
export type HubView = 'browse' | 'play' | 'comment' | 'hub';

/**
 * The hub's tasks by the `customId` of their choreo: the refs the agent server itself writes on
 * the URL (`choreo=`). Matched by customId, never by guid, so no repository guid lives in code.
 */
export const HUB_TASKS: Readonly<Record<string, Exclude<HubView, 'hub'>>> = {
  'pick-recording': 'browse',
  'play-recording': 'play',
  'comment-recording': 'comment',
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
 * Provided by the page that shows the session.
 */
@Injectable()
export class HubViewState {
  private readonly session = inject(LeanScopeSessionService);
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

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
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
