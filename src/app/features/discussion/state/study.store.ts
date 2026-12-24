import { Injectable, computed, inject, signal } from '@angular/core';
import { LEANSCOPE_CONFIG } from '../../../leanscope/leanscope.config';
import { withPortrait } from '../model/portrait-match';
import { EMPTY_STUDY, type Study, type Stimulus } from '../model/study.model';

const PLACEMENTS_KEY = 'discussion.stimulus-placements';

/**
 * The study the discussion shows: the one a recording (from the repository, a file or a demo)
 * brings along. Stimulus placements on the timeline are the user's and live in this browser.
 */
@Injectable()
export class StudyStore {
  private readonly agentServerUrl = inject(LEANSCOPE_CONFIG).agentServerUrl;

  private readonly _study = signal<Study>(EMPTY_STUDY);
  private readonly placements = signal<Record<string, { start: number; end: number }>>(
    readPlacements(),
  );

  readonly study = computed<Study>(() => {
    const study = this._study();
    const placed = this.placements();
    return {
      ...study,
      // A participant without an image of its own gets one matched from the public catalog.
      screener: study.screener && {
        ...study.screener,
        participants: study.screener.participants.map((p) => withPortrait(this.agentServerUrl, p)),
      },
      stimuli: study.stimuli.map((s) => ({ ...s, ...placed[s.guid] })),
    };
  });
  readonly participants = computed(() => this.study().screener?.participants ?? []);
  readonly guide = computed(() => this.study().guide);
  readonly questions = computed(() => this.guide()?.blocks.flatMap((b) => b.questions) ?? []);

  /** Shows a given study: a recording's, or the empty one. */
  load(study: Study): void {
    this._study.set(study);
  }

  placeStimulus(stimulus: Pick<Stimulus, 'guid' | 'start' | 'end'>): void {
    this.placements.update((all) => {
      const next = { ...all, [stimulus.guid]: { start: stimulus.start, end: stimulus.end } };
      writePlacements(next);
      return next;
    });
  }
}

function readPlacements(): Record<string, { start: number; end: number }> {
  try {
    return JSON.parse(localStorage.getItem(PLACEMENTS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function writePlacements(value: Record<string, { start: number; end: number }>): void {
  try {
    localStorage.setItem(PLACEMENTS_KEY, JSON.stringify(value));
  } catch {
    // Private mode or blocked storage: placements then last for this visit only.
  }
}
