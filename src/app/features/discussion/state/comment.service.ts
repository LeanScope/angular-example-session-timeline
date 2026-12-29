import { Injectable, computed, inject, signal } from '@angular/core';
import {
  STEP_COMMENT_TEXT_MAX,
  type CommentResult,
  type StepComment,
} from '@leanscope/app-kit-angular';
import type { LeanScopeSessionService } from '@leanscope/app-kit-angular';
import { DiscussionService } from './discussion.service';

/** The comments of one phrase (a step of the recording), as far as they are read. */
export interface StepThread {
  /** Oldest first; `null` until the first read answered. */
  comments: StepComment[] | null;
  /** A read is on its way. */
  loading: boolean;
  /** A comment is being written or removed. */
  saving: boolean;
  /** Why the last read or write failed, in words for the user. */
  error: string | null;
}

const EMPTY: StepThread = { comments: null, loading: false, saving: false, error: null };

/** How far the whole recording's comments are read. */
export interface RecordingRead {
  loading: boolean;
  /** The read answered: steps without a thread have no comments. */
  loaded: boolean;
  error: string | null;
}

const UNREAD: RecordingRead = { loading: false, loaded: false, error: null };

/**
 * The comments on the phrases of the recording shown, through the session's comment routes
 * (`LeanScopeSessionService.listRecordingComments` & co.). Showing a recording reads all its
 * comments in one call (`…/recordings/<scenario>/comments`); they are kept per recording, so going
 * back to a recording shows what was read. A single phrase can still be read again (`load`).
 *
 * Provided by the page that shows the recording.
 */
@Injectable()
export class CommentService {
  /** The page's session (`DiscussionService.session`), never the root one. */
  private readonly session: LeanScopeSessionService = inject(DiscussionService).session;

  /** The threads by recording, then by step. */
  private readonly all = signal<Record<string, Record<string, StepThread>>>({});
  /** The bulk reads, by recording. */
  private readonly reads = signal<Record<string, RecordingRead>>({});
  private readonly _recording = signal<string | null>(null);
  /** The recording whose phrases are commented. */
  readonly recording = this._recording.asReadonly();
  /** How far the comments of the recording shown are read. */
  readonly read = computed(() => this.reads()[this._recording() ?? ''] ?? UNREAD);
  /** The threads of the recording shown, by step guid. */
  readonly threads = computed(() => this.all()[this._recording() ?? ''] ?? {});
  /** How many comments each phrase has, for the phrases read so far. */
  readonly counts = computed(() => {
    const counts: Record<string, number> = {};
    for (const [step, thread] of Object.entries(this.threads())) {
      if (thread.comments) counts[step] = thread.comments.length;
    }
    return counts;
  });
  /** The comments of the recording shown, for the steps that have any. */
  readonly byStep = computed(() => {
    const byStep: Record<string, StepComment[]> = {};
    for (const [step, thread] of Object.entries(this.threads())) {
      if (thread.comments?.length) byStep[step] = thread.comments;
    }
    return byStep;
  });

  /** The recording shown now (or none); its comments are read the first time it is shown. */
  show(recording: string | null): void {
    this._recording.set(recording);
    if (recording) void this.loadAll();
  }

  /** The thread of one phrase of the recording shown. */
  thread(stepGuid: string): StepThread {
    const thread = this.threads()[stepGuid];
    if (thread) return thread;
    return this.read().loaded ? { ...EMPTY, comments: [] } : EMPTY;
  }

  /** Reads the comments of every phrase of the recording shown; again only with `force`, or after a failure. */
  async loadAll(force = false): Promise<void> {
    const recording = this._recording();
    if (!recording) return;
    const before = this.reads()[recording] ?? UNREAD;
    if (before.loading || (before.loaded && !force)) return;
    this.patchRead(recording, { loading: true, error: null });
    const result = await this.session.listRecordingComments(recording);
    if (!result.ok) {
      this.patchRead(recording, { loading: false, error: messageOf(result, 'gelesen') });
      return;
    }
    const grouped: Record<string, StepComment[]> = {};
    for (const comment of result.value) (grouped[comment.stepGuid] ??= []).push(comment);
    this.all.update((all) => {
      const threads = { ...(all[recording] ?? {}) };
      // Read phrases that have no comments (any more) are empty; the others take the server's list.
      for (const [step, thread] of Object.entries(threads)) {
        if (!grouped[step] && thread.comments) threads[step] = { ...thread, comments: [] };
      }
      for (const [step, comments] of Object.entries(grouped)) {
        threads[step] = { ...(threads[step] ?? EMPTY), comments, loading: false };
      }
      return { ...all, [recording]: threads };
    });
    this.patchRead(recording, { loading: false, loaded: true });
  }

  /** Reads a phrase's comments; again only with `force`, or after a failed read. */
  async load(stepGuid: string, force = false): Promise<void> {
    const recording = this._recording();
    if (!recording) return;
    const before = this.threadOf(recording, stepGuid);
    const readAll = this.reads()[recording]?.loaded;
    if (before.loading || ((before.comments || readAll) && !force)) return;
    this.patch(recording, stepGuid, { loading: true, error: null });
    const result = await this.session.listComments(stepGuid);
    this.patch(
      recording,
      stepGuid,
      result.ok
        ? { loading: false, comments: result.value }
        : { loading: false, error: messageOf(result, 'gelesen') },
    );
  }

  /**
   * Comments a phrase. False (and the thread's `error` says why) when the text is empty or too
   * long, or the server refused it; the comment shows once the server has it.
   */
  async add(stepGuid: string, text: string): Promise<boolean> {
    const recording = this._recording();
    const value = text.trim();
    if (!recording) return false;
    if (!value || value.length > STEP_COMMENT_TEXT_MAX) {
      this.patch(recording, stepGuid, {
        error: value ? `Höchstens ${STEP_COMMENT_TEXT_MAX} Zeichen.` : 'Der Kommentar ist leer.',
      });
      return false;
    }
    if (this.threadOf(recording, stepGuid).saving) return false;
    this.patch(recording, stepGuid, { saving: true, error: null });
    const result = await this.session.addComment(stepGuid, value);
    if (!result.ok) {
      this.patch(recording, stepGuid, { saving: false, error: messageOf(result, 'gespeichert') });
      return false;
    }
    const comments = this.threadOf(recording, stepGuid).comments ?? [];
    this.patch(recording, stepGuid, {
      saving: false,
      comments: [...comments.filter((c) => c.guid !== result.value.guid), result.value],
    });
    return true;
  }

  /** Removes a comment from a phrase; one that is gone already is dropped as well. */
  async remove(stepGuid: string, commentGuid: string): Promise<boolean> {
    const recording = this._recording();
    if (!recording || this.threadOf(recording, stepGuid).saving) return false;
    this.patch(recording, stepGuid, { saving: true, error: null });
    const result = await this.session.deleteComment(stepGuid, commentGuid);
    const gone = result.ok || result.code === 'comment-not-found';
    const comments = this.threadOf(recording, stepGuid).comments;
    this.patch(recording, stepGuid, {
      saving: false,
      ...(gone && comments ? { comments: comments.filter((c) => c.guid !== commentGuid) } : {}),
      ...(gone || result.ok ? {} : { error: messageOf(result, 'entfernt') }),
    });
    return gone;
  }

  private threadOf(recording: string, stepGuid: string): StepThread {
    return this.all()[recording]?.[stepGuid] ?? EMPTY;
  }

  private patchRead(recording: string, change: Partial<RecordingRead>): void {
    this.reads.update((reads) => ({ ...reads, [recording]: { ...(reads[recording] ?? UNREAD), ...change } }));
  }

  private patch(recording: string, stepGuid: string, change: Partial<StepThread>): void {
    this.all.update((all) => {
      const threads = all[recording] ?? {};
      return { ...all, [recording]: { ...threads, [stepGuid]: { ...(threads[stepGuid] ?? EMPTY), ...change } } };
    });
  }
}

/** Why a comment route said no, in words for the user; `what`: "gelesen", "gespeichert", … */
export function messageOf(result: Extract<CommentResult<unknown>, { ok: false }>, what: string): string {
  if (result.code === 'login-expired') {
    // The kit has dropped the login by now: sent again, the comment is stored without an author.
    return 'Deine Anmeldung ist abgelaufen, der Kommentar ist nicht gespeichert. Melde dich neu an, um unter deinem Namen zu kommentieren; ohne Anmeldung erscheint er ohne Namen.';
  }
  if (result.code === 'login-refused') {
    return 'Deine Anmeldung gilt nicht mehr, der Kommentar ist nicht gespeichert. Melde dich neu an, um zu kommentieren.';
  }
  if (result.code === 'no-write-credential' || result.status === 401) return 'Melde dich an, um zu kommentieren.';
  if (result.code === 'not-a-recording') return 'Diese Phrase gehört zu keiner Aufzeichnung und kann nicht kommentiert werden.';
  if (result.code === 'step-not-found') return 'Diese Phrase gibt es in der Aufzeichnung nicht mehr.';
  if (result.status === 0) return `Der Kommentar konnte nicht ${what} werden: der Server ist nicht erreichbar.`;
  return `Der Kommentar konnte nicht ${what} werden (${result.status}): ${result.message}`;
}
