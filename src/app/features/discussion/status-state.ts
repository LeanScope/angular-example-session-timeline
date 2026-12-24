import type { DsStatusState } from '@leanscope/app-kit-angular/design-system';

/** What the header LED of the discussion page is made of. */
export interface StatusInputs {
  /** A recording is on the page (a demo, an imported file, `?recording=`, or the hub's). */
  recorded: boolean;
  /**
   * A live session stands behind the page (the hub's, or one LeanScope launched): its recording,
   * if any, is the session's, not a demo.
   */
  live: boolean;
  /** The session failed. */
  error: boolean;
  /** The session is at work (not while it asks: then it waits for the user). */
  working: boolean;
  /** In the hub: ready whenever the session waits for the user. */
  inHub: boolean;
  /** A guide or turns are on the page. */
  hasContent: boolean;
}

/**
 * The state of the header LED. "Demo" only for a recording no live session stands behind: in the
 * hub, the session's recording is shown while the session runs, and the LED says what it does.
 */
export function statusStateOf(s: StatusInputs): DsStatusState {
  if (s.recorded && !s.live) return 'demo';
  if (s.error) return 'error';
  if (s.working) return 'thinking';
  if (s.inHub) return 'ready';
  return s.hasContent ? 'ready' : 'idle';
}
