import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { answerFields } from '../../../leanscope/answer-fields';
import { LeanScopeSessionBinding, type Encode } from '../../../leanscope/binding/session-binding';
import { SLOT_PLACES, placeId, type SlotPlace } from '../model/slots';
import { DiscussionUiState } from './discussion-ui.state';
import { askedPlaceOf } from './session-areas';
import type { DocumentJob, DropZone } from '../model/drop-zones';

/** The slot (its key in the session binding) each drop zone answers. */
const ZONE_SLOT = Object.fromEntries(
  Object.entries(SLOT_PLACES).flatMap(([key, place]) => (place.kind === 'zone' ? [[place.zone, key]] : [])),
) as Partial<Record<DropZone, string>>;

/**
 * The choreo's input slots, answered where the app has a place for them.
 *
 * When the discussion session asks for a slot the app knows (by its key, see `slots.ts`), the app
 * highlights its place until it is answered: a track head of the timeline for the cast. A document
 * dropped on the timeline is the value of its slot in the session binding: it goes in at once
 * when the session asks for it, else as soon as it does. This service adds what the user sees of
 * that: the status line of each document.
 */
@Injectable()
export class SlotService {
  private readonly binding = inject(LeanScopeSessionBinding);
  private readonly ui = inject(DiscussionUiState);
  private readonly session = this.binding.session;

  /** The status line of the document held for each zone, until its slot took it. */
  private readonly held = new Map<DropZone, number>();
  private readonly _jobs = signal<DocumentJob[]>([]);
  private seq = 0;

  /** The place of the slot the session asks for right now, if the app has one. */
  readonly asked = computed<SlotPlace | null>(() => askedPlaceOf(this.binding));
  /** What the session said when it asked, for the highlighted place. */
  readonly askedText = computed(() => {
    const question = this.session.pendingQuestion();
    return this.asked() ? (question?.question?.trim() ?? '') : '';
  });
  /** Status lines of the documents handed to the session, per zone. */
  readonly jobs = this._jobs.asReadonly();

  constructor() {
    // The asked place is highlighted where the user looks (the timeline reads it from there).
    effect(() => {
      const place = this.asked();
      untracked(() => this.ui.askedPlace.set(place ? placeId(place) : null));
    });
  }

  /** Whether there is a session for drops to go to. */
  readonly active = computed(() => this.session.session() !== null);

  jobsOf(zone: DropZone): DocumentJob[] {
    return this._jobs()
      .filter((j) => j.zone === zone)
      .reverse();
  }

  dismiss(id: number): void {
    this._jobs.update((jobs) => jobs.filter((j) => j.id !== id));
    for (const [zone, job] of this.held) {
      if (job !== id) continue;
      this.held.delete(zone);
      const slot = ZONE_SLOT[zone];
      if (slot) this.binding.slot(slot).release();
    }
  }

  /** Files dropped on a zone: they answer its slot now, or as soon as the session asks for it. */
  drop(zone: DropZone, files: File[]): void {
    const key = ZONE_SLOT[zone];
    if (files.length === 0 || !key) return;
    const previous = this.held.get(zone);
    if (previous !== undefined) this.dismiss(previous);
    const slot = this.binding.slot(key);
    const job = this.addJob(zone, files);
    this.held.set(zone, job);
    if (!slot.asked()) {
      this.update(job, { state: 'reading', message: 'Wird übergeben, sobald danach gefragt wird.' });
    }
    let refused = 'Nicht angenommen.';
    // The bytes are parked when the session asks: its question says how many files it takes.
    const encode: Encode = (ask) => {
      const field = answerFields(ask.question).find((f) => f.kind === 'file');
      if (!field) {
        refused = 'Die Frage nimmt keine Datei an.';
        throw new Error(refused);
      }
      this.update(job, { state: 'uploading', message: 'Wird übergeben …' });
      const refs = (field.multiple ? files : files.slice(0, 1)).map((f) => this.session.parkFile(f));
      return field.multiple ? refs : refs[0];
    };
    void slot.set(files, encode).then((outcome) => {
      // Replaced by a later drop, or dismissed: its status line is gone already.
      if (outcome === 'replaced') return;
      if (this.held.get(zone) === job) this.held.delete(zone);
      this.update(
        job,
        outcome === 'taken'
          ? { state: 'done', message: 'Übergeben.' }
          : {
              state: 'error',
              message: outcome === 'dropped' ? 'Die Sitzung ist beendet.' : (this.session.error() ?? refused),
            },
      );
    });
  }

  private addJob(zone: DropZone, files: File[]): number {
    const id = ++this.seq;
    this._jobs.update((jobs) => [
      ...jobs,
      { id, zone, fileNames: files.map((f) => f.name), state: 'uploading', message: '' },
    ]);
    return id;
  }

  private update(id: number, patch: Partial<DocumentJob>): void {
    this._jobs.update((jobs) => jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  }
}
