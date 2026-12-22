import {
  DestroyRef,
  Injectable,
  Injector,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { LeanScopeLaunch } from '../../../leanscope/leanscope-launch.service';
import { LEANSCOPE_CONFIG } from '../../../leanscope/leanscope.config';
import { castFromSession } from '../model/cast';
import { withPortrait } from '../model/portrait-match';
import { LeanScopeSessionBinding } from '../../../leanscope/binding/session-binding';
import {
  castFromSlots,
  personaAnswer,
  personaChoices,
  type CastRole,
} from '../model/slots';
import { askedPlaceOf } from './session-areas';
import { MODERATOR_ROLE, toTranscript } from '../model/transcript-mapper';
import { initialsOf, type Participant, type Transcript } from '../model/study.model';
import { StudyStore } from './study.store';
import { createSession } from './session-factory';

/** The cast picked on the timeline: held until the session asks for it, then submitted. */
export interface CastDraft {
  moderator: string | null;
  participants: string[];
}

/** A persona of the session's roster, as the timeline's persona menu lists it. */
export interface RosterEntry {
  guid: string;
  name: string;
  initials: string;
  imageUrl?: string;
}

/**
 * The simulated group discussion: one session of the configured choreo
 * (LEANSCOPE_CHOREO_SCENARIO_GUID), shown as a transcript on the timeline.
 *
 * Who takes part:
 * - The study's participants (screener), when a recording brings them along.
 * - In a choreo with input slots (it asks for the moderator and the participants), whoever the
 *   answered slots name. Until they are answered, whoever the user picked on the timeline. The
 *   choreo's director (who asks for the inputs) speaks in the chat widget, not on the timeline.
 * - Otherwise, e.g. when a recorded choreo is replayed, whoever speaks in the session, named and
 *   portrayed from the session's persona roster (see `castFromSession`).
 *
 * Its session is the app's entry session: signed in, the app creates it itself and hands it to
 * `LeanScopeLaunch.adopt()`, so the repository is read through it (session-scoped reads).
 */
@Injectable()
export class DiscussionService {
  private readonly store = inject(StudyStore);
  private readonly launch = inject(LeanScopeLaunch);
  private readonly agentServerUrl = inject(LEANSCOPE_CONFIG).agentServerUrl;
  private readonly injector = inject(Injector);
  readonly session = createSession(this.injector);
  /**
   * The page's binding to this session. Read when first needed, never while this service is
   * built: the binding reads `session` from here.
   */
  private get binding(): LeanScopeSessionBinding {
    return this.injector.get(LeanScopeSessionBinding);
  }
  /** A recorded discussion shown instead of a live session (demo or imported file). */
  private readonly recorded = signal<Transcript | null>(null);
  /** Speakers that are not participants, by guid (the moderator). */
  private readonly names = signal<Record<string, string>>({});
  private readonly _moderatorImage = signal<string | null>(null);
  private readonly _moderatorColor = signal<string | null>(null);
  private readonly _moderatorRole = signal<string | null>(null);
  /** Personas that asked for an input: the choreo's director(s). */
  private readonly askers = signal<ReadonlySet<string>>(new Set());

  readonly state = this.session.state;
  readonly pendingQuestion = this.session.pendingQuestion;
  readonly error = this.session.error;
  readonly running = computed(() => this.recorded() === null && this.session.isActive());

  /** The cast as the session's answered slots name it. */
  private readonly slotCast = computed(() => castFromSlots(this.session.steps()));
  /** The cast slot the session asks for right now, if any. */
  readonly askedCast = computed<CastRole | null>(() => {
    const place = askedPlaceOf(this.binding);
    return place?.kind === 'cast' ? place.role : null;
  });
  /** The session's choreo has input slots this app knows: the cast comes from them. */
  readonly slotted = computed(
    () =>
      this.recorded() === null &&
      (this.slotCast().slotted || askedPlaceOf(this.binding) !== null),
  );
  /** The picks on the timeline; follows the answered slots whenever they change. */
  readonly castDraft = linkedSignal<CastDraft>(() => {
    const { moderator, participants } = this.slotCast();
    return { moderator, participants };
  });

  /** The session's personas, minus the director(s), with portraits. */
  readonly roster = computed<RosterEntry[]>(() => {
    const askers = this.askers();
    return this.session
      .actors()
      .filter((a) => !askers.has(a.guid))
      .map((a) => this.entry(a.guid));
  });

  /** Who speaks in the live (or attached) session; null while a recording is shown. */
  private readonly cast = computed(() => {
    if (this.recorded()) return null;
    const known = new Set(this.store.participants().map((p) => p.guid));
    return castFromSession(this.session.steps(), this.session.actors(), known);
  });

  /** The study's participants, or else those of the slots, or else the speakers of the session. */
  readonly participants = computed<Participant[]>(() => {
    const fromStudy = this.store.participants();
    if (fromStudy.length > 0) return fromStudy;
    if (this.slotted()) {
      return this.castDraft().participants.map((guid) => {
        const { initials, name, imageUrl } = this.entry(guid);
        return { guid, name, initials, filled: true, ...(imageUrl ? { imageUrl } : {}) };
      });
    }
    // A participant without an image of its own gets one matched from the public catalog.
    return (this.cast()?.participants ?? []).map((p) => withPortrait(this.agentServerUrl, p));
  });

  /** The moderator's persona guid, in a choreo with slots. */
  private readonly slotModerator = computed(() =>
    this.slotted() ? this.castDraft().moderator : null,
  );

  readonly moderatorName = computed(() => {
    const guid = this.slotModerator();
    if (guid) return this.entry(guid).name;
    if (this.slotted()) return 'Moderation';
    return this.cast()?.moderator?.name ?? Object.values(this.names())[0] ?? 'Moderation';
  });
  readonly moderatorImage = computed(() => {
    const guid = this.slotModerator();
    if (guid) return this.entry(guid).imageUrl ?? null;
    if (this.slotted()) return null;
    return this.cast() ? (this.cast()?.moderator?.imageUrl ?? null) : this._moderatorImage();
  });
  /**
   * The moderator persona's colour (for the role badge). Known for a recording only: a session's
   * roster (`actors` frame) carries no colours.
   */
  readonly moderatorColor = computed(() => (this.recorded() ? this._moderatorColor() : null));
  /**
   * The badge on the moderator's track: "Moderator", or for a recording whose first speaker only
   * stands in for one (nobody has the Group Role), that persona's own primary role.
   */
  readonly moderatorRole = computed(() => (this.recorded() && this._moderatorRole()) || MODERATOR_ROLE);

  readonly transcript = computed<Transcript>(() => {
    const recorded = this.recorded();
    if (recorded) return recorded;
    const participants = this.participants();
    if (this.slotted()) {
      const moderator = this.slotModerator();
      return toTranscript(this.session.steps(), {
        participants,
        names: moderator ? { [moderator]: this.moderatorName() } : {},
        speakers: new Set([...(moderator ? [moderator] : []), ...participants.map((p) => p.guid)]),
      });
    }
    const moderator = this.cast()?.moderator;
    return toTranscript(this.session.steps(), {
      participants,
      names: moderator ? { ...this.names(), [moderator.guid]: moderator.name } : this.names(),
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.session.stop();
      this.launch.adopt(null);
    });
    // The entry session is what the repository is read through; if none can be created, whoever
    // waits for one hears why.
    effect(() => {
      const url = this.session.session()?.controllerUrl ?? null;
      const failed = this.session.state() === 'error' && !url;
      untracked(() => {
        if (url) this.launch.adopt(url);
        else if (failed) this.launch.adopt(null, this.session.error() ?? 'The session could not be created.');
      });
    });
    effect(() => {
      const asker = this.session.pendingQuestion()?.askedBy;
      if (asker && !this.askers().has(asker)) this.askers.update((all) => new Set([...all, asker]));
    });
  }

  start(): Promise<void> {
    this.recorded.set(null);
    this.askers.set(new Set());
    if (this.takePrepared()) return this.session.begin();
    return this.session.start();
  }

  /** The session `prepare()` created; nobody has opened its start gate yet. */
  private readonly _prepared = signal(false);
  /** True while the session is only prepared (created, its start gate still closed). */
  readonly prepared = this._prepared.asReadonly();

  /**
   * Creates the entry choreo's session without opening its start gate (`autoStart: false`, or the
   * picked app's launch, which waits there too). Nothing runs yet, but what the session sends
   * first can be read: the repository, through its published queries. `start()` and
   * `launchApp()` then open this session instead of creating another one.
   *
   * Does nothing when a session is already there or on its way.
   */
  async prepare(): Promise<void> {
    if (this.session.session() || this.session.state() === 'connecting') return;
    this._prepared.set(false);
    await this.session.start({ autoStart: false });
    this._prepared.set(!!this.session.session() && this.session.state() !== 'error');
  }

  /** True (once) when the session `prepare()` created is still there to be started. */
  private takePrepared(): boolean {
    const state = this.session.state();
    const usable = this._prepared() && !!this.session.session() && state !== 'error' && state !== 'ended';
    this._prepared.set(false);
    return usable;
  }

  /**
   * Follows a discussion LeanScope started (run-choreo opens the app with `?sessionToken=`) and
   * opens its start gate: opening the window is the user's "start".
   */
  async attach(sessionToken: string): Promise<void> {
    this._prepared.set(false);
    this.recorded.set(null);
    this.askers.set(new Set());
    if (await this.session.attach(sessionToken)) await this.session.begin();
  }

  /**
   * Starts the session of the app resource the URL names (`?repo=…&app=…`) and
   * opens its start gate, as `attach()` does for one LeanScope started: opening it is the start.
   */
  async launchApp(): Promise<void> {
    if (this.takePrepared()) {
      // The prepared session is the app's: open its gate.
      this.recorded.set(null);
      this.askers.set(new Set());
      return this.session.begin();
    }
    await this.start();
    if (this.session.session() && this.session.state() !== 'error') await this.session.begin();
  }

  answer(value: Record<string, unknown>): Promise<boolean> {
    return this.session.submit(value);
  }

  // --- Cast on the timeline ----------------------------------------------------------------------

  /** Whether the user can still pick for this role (the session has not got its answer yet). */
  castEditable(role: CastRole): boolean {
    return this.slotted() && !this.slotCast().answered[role];
  }

  /** The personas the user can add for a role: those offered, minus those already cast. */
  castOptions(role: CastRole): RosterEntry[] {
    const { moderator, participants } = this.castDraft();
    const taken = new Set([...(moderator ? [moderator] : []), ...participants]);
    const question = this.askedCast() === role ? this.session.pendingQuestion() : null;
    const offered = personaChoices(question);
    const options = offered
      ? offered.map((o) => this.entry(o.guid, o.label))
      : this.roster();
    return options.filter((o) => !taken.has(o.guid));
  }

  pickModerator(guid: string): void {
    this.castDraft.update((d) => ({
      moderator: guid,
      participants: d.participants.filter((p) => p !== guid),
    }));
  }

  addParticipant(guid: string): void {
    this.castDraft.update((d) =>
      d.participants.includes(guid) ? d : { ...d, participants: [...d.participants, guid] },
    );
  }

  removeParticipant(guid: string): void {
    this.castDraft.update((d) => ({ ...d, participants: d.participants.filter((p) => p !== guid) }));
  }

  /** Answers the asked cast slot with the picks: the value of its slot in the session binding. */
  async submitCast(role: CastRole): Promise<boolean> {
    if (this.askedCast() !== role) return false;
    const draft = this.castDraft();
    const guids = role === 'moderator' ? (draft.moderator ? [draft.moderator] : []) : draft.participants;
    if (guids.length === 0) return false;
    // Shaped as the question wants it (a guid, an entity ref, or a list of them).
    const outcome = await this.binding
      .slot(role)
      .set(guids, (ask) => Object.values(personaAnswer(ask.question, guids))[0]);
    return outcome === 'taken';
  }

  /**
   * Shows a recorded discussion (with its own times) instead of a live session. A discussion of
   * the page's own ends with it; an app's session (the address names an app) stays: the
   * recording is what that session is about (its hub, playback and comments run on it).
   */
  showRecorded(
    transcript: Transcript,
    moderator: { guid: string; name: string; imageUrl: string | null; color?: string | null },
  ): void {
    if (!this.launch.address()) this.session.stop();
    this.names.set({ [moderator.guid]: moderator.name });
    this._moderatorImage.set(moderator.imageUrl);
    this._moderatorColor.set(moderator.color ?? null);
    this._moderatorRole.set(null);
    this.recorded.set(transcript);
  }

  /** Takes the recording away: the timeline shows the live session again (none yet). */
  clearRecorded(): void {
    this.recorded.set(null);
    this.names.set({});
    this._moderatorImage.set(null);
    this._moderatorColor.set(null);
    this._moderatorRole.set(null);
  }

  /** The recording with its turns assigned to the guide the repository gave it. */
  setRecorded(transcript: Transcript): void {
    if (this.recorded()) this.recorded.set(transcript);
  }

  /** The recording's moderator portrait, once the repository has answered. */
  setModeratorImage(url: string | null): void {
    this._moderatorImage.set(url);
  }

  /** The recording's moderator colour, once the repository has answered. */
  setModeratorColor(color: string | null): void {
    this._moderatorColor.set(color);
  }

  /** The role the recording's moderator track shows instead of "Moderator" (null: "Moderator"). */
  setModeratorRole(role: string | null): void {
    this._moderatorRole.set(role);
  }

  /** Name and portrait of a persona of the roster (or the label the question gives it). */
  private entry(guid: string, label?: string): RosterEntry {
    const actor = this.session.actors().find((a) => a.guid === guid);
    const name = actor?.name.trim() || label || 'Unbekannt';
    const portrayed = withPortrait(this.agentServerUrl, {
      guid,
      name,
      initials: initialsOf(name),
      filled: true,
      ...(actor?.imageUrl ? { imageUrl: actor.imageUrl } : {}),
    });
    return {
      guid,
      name,
      initials: portrayed.initials,
      ...(portrayed.imageUrl ? { imageUrl: portrayed.imageUrl } : {}),
    };
  }
}
