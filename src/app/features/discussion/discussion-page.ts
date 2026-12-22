import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { DsButton, DsIcon, DsStatus, type DsStatusState } from '../../design-system';
import { LEANSCOPE_CONFIG, missingConfig } from '../../leanscope/leanscope.config';
import { RepositoryResourcesService, isUnreachableRead } from '../../leanscope/repository-resources.service';
import { AppLauncher, type LaunchTarget } from '../../leanscope/app-launcher.service';
import { APP_URL_PARAMS, appAddressParams, supportModeParams } from '../../leanscope/app-address';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { LeanScopeLaunch } from '../../leanscope/leanscope-launch.service';
import { SupportWidget } from '../../leanscope/ui/support-widget';
import { APP_ENV } from '../app-env';
import { ShellContext, type ShellStatus } from '../shell/shell-context';
import { arrangeBlocks } from './model/arrangement';
import { EMPTY_STUDY, type Stimulus, type Study } from './model/study.model';
import { toSelfContainedVtt } from './model/vtt-export';
import { fromWebVtt, vttCast, type ImportedDiscussion } from './model/vtt-import';
import { moderatorRefsFromPersonas } from './model/actor-traits';
import { withPublicImages } from './model/repository-stimuli';
import { guideFromSources, toRepositoryGuide } from './model/repository-guide';
import { matchQuestions } from './model/question-match';
import {
  RECORDING_QUERY_KEYS,
  readResources,
  rowsOf,
  type RecordingQueries,
  type ResourceRow,
  type RunPublished,
} from './model/recording-queries';
import {
  loadRecording,
  topicQuestions,
  type RecordingEntry,
  type RepositoryRecording,
} from './model/repository-recording';
import { RecordingPicker } from './ui/recording-picker';
import {
  type PersonaRow,
  repositoryColorOf,
  repositoryRoleOf,
  repositoryImageOf,
  toRepositoryPersonas,
  withRepositoryPersonas,
} from './model/repository-personas';
import { DiscussionQuestion } from './discussion-question';
import { PersonaDetail } from './detail/persona-detail';
import { PanelroomPreview } from './preview/panelroom-preview';
import { QuestionSidebar } from './sidebar/question-sidebar';
import { DiscussionUiState } from './state/discussion-ui.state';
import { DiscussionService } from './state/discussion.service';
import { SlotService } from './state/slot.service';
import { StudyStore } from './state/study.store';
import { ZONE_LABEL, type DropZone } from './model/drop-zones';
import { MultitrackTimeline, type TimelineCast } from './timeline/multitrack-timeline';
import type { CastRole } from './model/slots';
import { DEMO_FILES, demoNameOf } from './demo';
import { RELEASED_QUERY_KEY, releasedFromQuery } from './model/released-recordings';
import { HubViewState, type HubView } from './state/hub-view';
import { BACK_FIELD, HUB_CHOICE_FIELD, NEED_INPUT_FIELD, RECORDING_FIELD } from './model/hub-choice';

/**
 * The fields the page answers with its own controls (hub choice and its input, recording, back):
 * a widget that stays on the page points to the page for a form asking only for these. Not the
 * analysis' `message` on its own: a director's free-text question uses that key, and only the
 * widget can answer it.
 */
const PAGE_ANSWERED_FIELDS = [HUB_CHOICE_FIELD, NEED_INPUT_FIELD, RECORDING_FIELD, BACK_FIELD] as const;
import { AnalysisState } from './state/analysis';
import { AnalysisPanel } from './analysis/analysis-panel';
import { PlayerService } from './player/player.service';
import { PlayerStrip } from './player/player-strip';
import { SpeechQueue } from './player/speech-queue';
import { RecordingTiles } from './ui/recording-tiles';
import { BusyLine } from './ui/busy-line';
import { CommentPopover } from './ui/comment-popover';
import { clockLabel } from './timeline/time-format';
import { CommentService } from './state/comment.service';

/**
 * The Panelroom preview at zoom 1, roughly: its width, its height without the speech bubble, and
 * the height of one bubble line. Player mode scales it up to the width and gives the height left
 * to the bubble, so long turns need no scrolling.
 */
const PREVIEW_WIDTH_REM = 48;
const PREVIEW_FRAME_REM = 9.75;
const BUBBLE_LINE_REM = 1.5;
/** The bubble's lines outside player mode, and the fewest and most in it. */
const BUBBLE_LINES = 3;
const PLAYER_BUBBLE_LINES = { min: 5, max: 14 };

const STATUS_LABEL: Record<DsStatusState, string> = {
  demo: 'Demo',
  thinking: 'Arbeitet …',
  ready: 'Bereit',
  error: 'Fehler',
  idle: 'Keine Unterlagen',
};

/**
 * The MVP's one screen: the group discussion (the entry choreo's session, or a recording) as a
 * multitrack timeline with the guide in the sidebar. The recordings to show are picked in the
 * middle of the top bar.
 *
 * `?demo` (or `?demo=wahlplakate`) shows a recorded discussion from a self-contained WebVTT in
 * `public/demo/`, so the screen can be tried without a repository. "Transkript importieren" shows
 * any such file the same way.
 */
@Component({
  selector: 'app-discussion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DsButton,
    DsIcon,
    DsStatus,
    DiscussionQuestion,
    MultitrackTimeline,
    PanelroomPreview,
    PersonaDetail,
    PlayerStrip,
    QuestionSidebar,
    RecordingPicker,
    RecordingTiles,
    BusyLine,
    CommentPopover,
    AnalysisPanel,
  ],
  providers: [
    StudyStore,
    DiscussionService,
    DiscussionUiState,
    SlotService,
    HubViewState,
    AnalysisState,
    SpeechQueue,
    PlayerService,
    CommentService,
  ],
  host: {
    '[class.player-mode]': 'player.open()',
    '[class.hub-panel-mode]': 'panelMode()',
    '[attr.data-theme]': "player.open() ? 'dark' : null",
    '(document:keydown.escape)': 'closePlayer()',
  },
  templateUrl: './discussion-page.html',
  styleUrl: './discussion-page.scss',
})
export class DiscussionPage implements OnInit {
  /** `?demo` or `?demo=<name>` (see DEMO_FILES) */
  readonly demo = input<string | undefined>();
  /**
   * `?sessionToken=<token>`: LeanScope (classic's app tiles, or the agent server plugin
   * `run-choreo`, with the theme's `uiBaseUrl` pointing here) already created the discussion
   * session; follow that one. `LeanScopeLaunch` takes it out of the address bar before the page
   * opens, so it is read from there (see `launchToken`).
   */
  readonly sessionToken = input<string | undefined>();
  /**
   * `?recording=<scenario guid>`: a recorded discussion of the connected repository (a
   * `Conversation` scenario), read from its steps. No `.vtt` is involved.
   */
  readonly recordingRef = input<string | undefined>(undefined, { alias: 'recording' });

  private readonly router = inject(Router);
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly launch = inject(LeanScopeLaunch);
  /** The session LeanScope opened the app for, if it did. */
  private readonly launchToken = computed(
    () => this.launch.sessionToken() ?? (this.sessionToken()?.trim() || undefined),
  );
  private readonly env = inject(APP_ENV);
  protected readonly store = inject(StudyStore);
  protected readonly discussion = inject(DiscussionService);
  protected readonly ui = inject(DiscussionUiState);
  protected readonly slots = inject(SlotService);
  private readonly widget = inject(SupportWidget);
  /** Plays a repository recording in its personas' voices, through the app's own session. */
  protected readonly player = inject(PlayerService);
  private readonly injector = inject(Injector);
  private readonly previewFold = viewChild<ElementRef<HTMLElement>>('previewFold');
  /** What the hub session shows (browse, play, comment, hub), from its `choreo` frames. */
  protected readonly hub = inject(HubViewState);
  /**
   * The page runs an app's hub session: the URL names the app, and the session reported which of
   * its tasks runs (a `choreo` frame came). A choreo running alone sends such frames too.
   */
  protected readonly inHub = computed(() => !this.isDemo() && !!this.launch.address() && this.hub.view() !== null);
  /**
   * How the support widget accompanies the session (`supportMode` on the address). `off`, as for
   * every enduser: it only appears while the session asks something the page has no place for.
   * Otherwise it stays for the whole session, so its chat can be read next to the screen and URL.
   */
  protected readonly supportMode = computed(() => (this.isDemo() ? 'off' : this.launch.address()?.supportMode ?? 'off'));
  /**
   * In the hub and while browsing, the page is the session's question as tiles: the tasks, or
   * the recordings. No timeline, preview or sidebars: those belong to playing and commenting.
   */
  protected readonly hubPanel = computed(() => {
    if (!this.inHub()) return false;
    // No recording on the page (none picked, closed with "X", or still loading): no timeline
    // and no sidebars, as they would have nothing to show. A recording shown is the page
    // itself, whatever task the session runs; the hub's tasks are its controls (▶, comments).
    return !this.shownRecording();
  });
  /**
   * The app's session is on its way: the URL names an app, and the session (launched, resumed or
   * followed) has not yet said which task runs. No timeline yet: it would show nothing.
   */
  protected readonly appStarting = computed(
    () => !this.isDemo() && !!this.launch.address() && this.hub.view() === null,
  );
  /** Why the app's session did not start (an unknown app or choreo, no access, …); null while it may. */
  protected readonly startFailure = computed(() => {
    if (!this.appStarting()) return null;
    const state = this.discussion.state();
    if (state !== 'error' && state !== 'ended') return null;
    return (
      this.discussion.error() ?? this.launcher.error() ?? 'Die Sitzung konnte nicht gestartet werden.'
    );
  });
  /**
   * What the main content waits for before it has anything to show: the app's session starting,
   * or a recording loading outside the hub; null when it shows the hub or the timeline.
   */
  protected readonly stageWaiting = computed<string | null>(() => {
    if (this.appStarting()) return this.startFailure() ? null : 'Sitzung wird gestartet …';
    if (!this.inHub() && this.loadingRecording() && !this.shownRecording()) return this.recordingLabel();
    return null;
  });
  /** The main content is a panel in place of the stage: the hub's tiles, a wait or a failure. */
  protected readonly panelMode = computed(
    () => this.hubPanel() || this.appStarting() || !!this.stageWaiting(),
  );
  /** The user closed the recording with "X": the session's pick stays closed until they pick. */
  private readonly recordingClosed = signal(false);
  /** What the page waits for in the hub, said where it is rebuilt; `null` when idle. */
  protected readonly hubBusy = computed(() => {
    if (!this.inHub()) return null;
    if (this.loadingRecording()) return 'Aufzeichnung wird geladen …';
    if (this.hubPanel() && this.hub.busy()) return 'Einen Moment …';
    return null;
  });
  protected readonly resources = inject(RepositoryResourcesService);
  /** Runs a published query through the session (launched, or the adopted entry session). */
  private readonly run: RunPublished = (query, variables) => this.resources.run(query, variables);

  /**
   * The recording queries, found by their keys among the resources the session's choreo links;
   * throws naming the keys that are missing.
   */
  private queries(): Promise<RecordingQueries> {
    return this.resources.guidsOf(RECORDING_QUERY_KEYS);
  }

  /** Resources by guid; nothing to read needs no query. */
  private async readResources(guids: readonly string[]): Promise<ResourceRow[]> {
    if (!guids.some((g) => g.trim())) return [];
    return readResources(this.run, (await this.queries()).resources, guids);
  }

  /** Personas by guid, as rows. */
  private async readPersonas(guids: readonly string[]): Promise<PersonaRow[]> {
    return rowsOf<PersonaRow>(await this.run((await this.queries()).personas, { guids }), 'personas');
  }
  /** Bumped per recording, so a slow repository answer never lands on the next one. */
  private recording = 0;
  /** The recording's guide is being read from its repository. */
  protected readonly guideLoading = signal(false);
  /**
   * Signed in without a session LeanScope launched: the entry choreo's session is created with
   * the page (launched, or only prepared), and the repository is read through it.
   */
  private sessionComing = false;
  /**
   * The repository can be read: through a session that is there (launched, or adopted), or that
   * is coming (`sessionComing`). Reads are session-scoped, so a demo alone reads nothing.
   */
  protected canRead(): boolean {
    return (
      this.resources.available &&
      (this.sessionComing || !!this.launchToken() || !!this.launch.sessionUrl())
    );
  }
  /** The picker of the repository's recordings: open, its list (`null` while read), its error. */
  protected readonly pickerOpen = signal(false);
  protected readonly recordings = signal<RecordingEntry[] | null>(null);
  protected readonly recordingsError = signal<string | null>(null);
  /** The scenario guid of the repository recording shown, if it is one. */
  protected readonly shownRecording = computed(() => this.transcript().scenarioGuid);
  /** The repository recording being read (its steps, then its personas, guide and stimuli). */
  protected readonly loadingRecording = signal<string | null>(null);
  /** What the top bar's recording switch says: the recording shown, else what it is for. */
  protected readonly recordingLabel = computed(() => {
    const guid = this.loadingRecording() ?? this.shownRecording();
    const listed = guid ? this.recordings()?.find((r) => r.guid === guid)?.title : undefined;
    if (this.loadingRecording()) return `${listed ?? 'Aufzeichnung'} wird geladen …`;
    return listed || this.recordedTitle() || 'Aufzeichnung wählen';
  });
  /** The recording shown, or on its way, as the breadcrumb names it; null when there is none. */
  protected readonly recordingCrumb = computed(() => {
    const guid = this.loadingRecording() ?? this.shownRecording();
    if (!guid) return null;
    return this.recordings()?.find((r) => r.guid === guid)?.title || this.recordedTitle() || 'Aufzeichnung';
  });
  /**
   * The tab the user asked for where no task stands behind it: outside the hub, and "Analyse"
   * while no recording is picked (the analysis task waits for one).
   */
  private readonly localView = signal<'discussion' | 'analysis'>('discussion');
  /**
   * The first level of the page: the discussion, or its analysis. In the hub it is where the
   * session is, or is on its way to (`hub.shown`): the tab follows the session both ways, also
   * when the support widget moved it.
   */
  protected readonly view = computed<'discussion' | 'analysis'>(() => {
    if (!this.inHub()) return this.localView();
    if (this.hub.shown() === 'analysis') return 'analysis';
    return this.localView() === 'analysis' && !this.hub.pick() ? 'analysis' : 'discussion';
  });
  /** Bumped per repository recording asked for, so a slow one never replaces a later choice. */
  private opening = 0;

  /** The comments on the phrases of the recording shown (read in one call, kept per recording). */
  protected readonly comments = inject(CommentService);
  /**
   * The phrases can be commented: in the hub, on a repository recording (its steps are a session
   * record's). Demos, imported files and an own discussion have no comment buttons.
   */
  protected readonly commentable = computed(() => this.inHub() && !!this.shownRecording());
  /** The comments for the timeline's comments row; null: no row. */
  protected readonly timelineComments = computed(() => (this.commentable() ? this.comments.byStep() : null));
  /** The phrase whose comments are open, and where its pill (or the click in the row) is. */
  protected readonly commentAt = signal<{
    guid: string;
    speaker: string;
    phrase: string;
    anchor: { top: number; bottom: number; left: number };
  } | null>(null);

  /**
   * The demo to show: `?demo[=<name>]`, else the one `npm run demo <name>` built for (APP_DEMO),
   * unless a session is to be followed.
   */
  private readonly demoName = computed(() =>
    demoNameOf({
      asked: this.demo(),
      built: this.env.demo,
      sessionToken: this.launchToken(),
      recording: this.recordingRef(),
    }),
  );
  protected readonly isDemo = computed(() => this.demoName() !== undefined);
  /** Title of the recording shown instead of a live session (demo or imported file), if any. */
  protected readonly recordedTitle = signal<string | null>(null);
  /** A recording is shown: nothing is read in or started. */
  protected readonly recorded = computed(
    () => this.isDemo() || this.recordedTitle() !== null || !!this.recordingRef()?.trim(),
  );
  /** Follows a session LeanScope started; the app's own configuration is not needed for it. */
  protected readonly attached = computed(() => !this.isDemo() && !!this.launchToken());
  /**
   * The URL names an app resource (`?repo=…&app=…`): its session brings repository and choreo
   * along. Without a session from LeanScope, the page launches it itself.
   */
  private readonly appPicked = computed(() => !this.isDemo() && !!this.launch.address());
  /** What a discussion of its own needs. */
  protected readonly missing = computed(() =>
    this.recorded() || this.attached() || this.appPicked() ? [] : missingConfig(this.config),
  );
  protected readonly notice = signal<string | null>(null);

  protected readonly study = this.store.study;
  /**
   * The study as the discussion shows it: when no screener names the participants, the speakers
   * of the session take their place (e.g. when a recorded choreo is replayed).
   */
  protected readonly discussionStudy = computed<Study>(() => {
    const study = this.study();
    if (study.screener?.participants.length) return study;
    const participants = this.discussion.participants();
    return participants.length
      ? { ...study, screener: { title: '', criteria: [], ...study.screener, participants } }
      : study;
  });
  protected readonly transcript = this.discussion.transcript;
  protected readonly blocks = computed(() => arrangeBlocks(this.store.guide(), this.transcript()));
  protected readonly selected = computed(() =>
    this.discussion.participants().find((p) => p.guid === this.ui.selectedParticipant()),
  );
  private readonly state = computed<DsStatusState>(() => {
    if (this.recorded()) return 'demo';
    if (this.discussion.state() === 'error') return 'error';
    // At work only while it is: a session that asks waits for the user.
    if (this.discussion.running() && this.discussion.state() !== 'asking') return 'thinking';
    if (this.inHub()) return 'ready';
    return this.study().guide || this.transcript().clips.length ? 'ready' : 'idle';
  });
  protected readonly status = computed<ShellStatus & { title: string | null }>(() => {
    // The session is on its way to where the page already points: said before anything else.
    if (this.inHub() && this.hub.syncing()) return { state: 'thinking', label: 'Wechselt …', title: null };
    const state = this.state();
    return {
      state,
      label: STATUS_LABEL[state],
      title:
        state === 'demo'
          ? `Aufzeichnung${this.recordedTitle() ? ` „${this.recordedTitle()}“` : ''}: nichts wird eingelesen oder gestartet.`
          : null,
    };
  });
  protected readonly shell = inject(ShellContext);
  /** The status lines of the documents handed to the session. */
  protected readonly jobs = this.slots.jobs;
  /** The cast the user picks on the timeline, in a choreo that asks for it. */
  protected readonly timelineCast = computed<TimelineCast | null>(() => {
    const d = this.discussion;
    if (!d.slotted()) return null;
    return {
      asked: d.askedCast(),
      editable: { moderator: d.castEditable('moderator'), participants: d.castEditable('participants') },
      options: { moderator: d.castOptions('moderator'), participants: d.castOptions('participants') },
      ready: d.castDraft().participants.length > 0,
    };
  });
  protected readonly hasClips = computed(() => this.transcript().clips.length > 0);
  /** No discussion can be started: a recording is shown, one runs, or the setup is incomplete. */
  protected readonly startDisabled = computed(
    () => this.recorded() || this.discussion.running() || this.missing().length > 0,
  );
  /**
   * The accent Play button starts the discussion; once there are phrases, it plays them in the
   * personas' voices (`/speak` on the app's own session).
   */
  protected readonly playLabel = computed(() => {
    if (!this.hasClips()) return 'Diskussion starten';
    const missing = this.player.missing();
    return missing.length ? `Abspielen braucht noch: ${missing.join('; ')}` : 'Diskussion abspielen';
  });
  /** Player mode always shows the preview, and as large as it fits (see `previewZoom`). */
  protected readonly previewShown = computed(() => this.player.open() || !this.ui.previewHidden());
  protected readonly previewOpen = computed(() => this.player.open() || this.ui.previewOpen());
  protected readonly previewZoom = signal(1);
  protected readonly previewLines = signal(BUBBLE_LINES);

  /**
   * The session's question as a form under the discussion: only when it asks for something the
   * timeline has no place for (a document counts: it may also be dropped on the timeline), and
   * there is no chat widget that shows it.
   */
  protected readonly showQuestion = computed(
    () =>
      !!this.discussion.pendingQuestion() &&
      this.slots.asked()?.kind !== 'cast' &&
      // The hub's own questions (task, recording, back) are answered by the page's controls.
      !(this.inHub() && this.hub.answersHere()) &&
      !this.widget.available,
  );

  constructor() {
    // Comments follow the recording shown; an open popover closes when it changes.
    effect(() => {
      const recording = this.commentable() ? this.shownRecording() ?? null : null;
      untracked(() => {
        if (recording !== this.comments.recording()) this.commentAt.set(null);
        this.comments.show(recording);
      });
    });
    // The breadcrumb of the app shell (if there is one): Home › Gruppendiskussion › <guide>.
    const shell = this.shell;
    effect(() => shell.status.set(this.status()));
    // In the hub, the session's recording (picked here, prefilled, or kept from before a
    // resume) is the one shown. The address never drives which recording that is.
    effect(() => {
      const pick = this.hub.pick();
      // A pick closed with "X" stays closed, also when the session's steps are read again.
      if (!this.inHub() || !pick || this.recordingClosed()) return;
      untracked(() => {
        if (pick === this.shownRecording() || pick === this.loadingRecording()) return;
        console.info(`[hub] showing the session's recording ${pick}`);
        void this.showRecording(pick);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      shell.status.set(null);
      this.widget.hide();
    });
    // A move of the session (asked for here, or made in the support widget) is the tab from then
    // on: the local wish only counts where no task stands behind the tab.
    effect(() => {
      const shown: HubView | null = this.hub.shown();
      if (shown === null || !this.inHub()) return;
      untracked(() => this.localView.set(shown === 'analysis' ? 'analysis' : 'discussion'));
    });
    // The session asks for a recording (it entered the browse task, e.g. by an answer in the
    // support widget): the page is the recordings to pick from, not the one picked before. A
    // pick made here is on its way through browse and stays. Once browse is left, the session
    // has its recording, and that one shows (the effect above), also after an earlier "×".
    let browsing = false;
    effect(() => {
      const now = this.inHub() && this.hub.running() === 'browse';
      untracked(() => {
        if (now && !browsing && !this.hub.wanted()?.recording && (this.shownRecording() || this.loadingRecording())) {
          console.info('[hub] the session asks for a recording: showing the recordings to pick from');
          this.recordingClosed.set(true);
          this.unloadRecording();
        }
        if (!now && browsing) this.recordingClosed.set(false);
        browsing = now;
      });
    });
    // A pick the session did not take is no longer the recording shown: the session's own pick
    // shows again (the effect above), or the recordings to pick from.
    effect(() => {
      const refused = this.hub.stuck()?.wanted.recording;
      if (!refused) return;
      untracked(() => {
        const showing = this.loadingRecording() ?? this.shownRecording();
        if (showing === refused && !this.hub.pick()) this.unloadRecording();
      });
    });
    // The session's chat shows in the agent server's support widget, only when the address asks
    // for it (`supportMode`): then one widget for the whole session, whatever the page shows or
    // answers. Endusers (`off`) never see it: the page answers the session's questions itself.
    effect(() => {
      const session = this.discussion.session.session();
      const supportMode = this.supportMode();
      if (supportMode === 'off' || !session?.sessionToken) return this.widget.hide();
      this.widget.show(session.sessionToken, { supportMode, hostSlots: PAGE_ANSWERED_FIELDS });
    });
    // The parked widget (minimized, or with a quick message) sits next to the place where the
    // current question is answered.
    effect((onCleanup) => {
      const place = this.ui.askedPlace();
      if (!place) return this.widget.anchorTo(null);
      // The place renders after the timeline's own effects.
      let frames = 0;
      let frame = 0;
      const find = () => {
        const element = document.querySelector<HTMLElement>('app-multitrack-timeline .vis-label.asked');
        if (element) this.widget.anchorTo(element);
        else if (++frames < 30) frame = requestAnimationFrame(find);
      };
      find();
      onCleanup(() => cancelAnimationFrame(frame));
    });
    // Player mode: the preview grows until it fills the room above the strip.
    afterRenderEffect((onCleanup) => {
      const fold = this.previewFold()?.nativeElement;
      if (!this.player.open() || !fold || typeof ResizeObserver === 'undefined') {
        this.previewZoom.set(1);
        this.previewLines.set(BUBBLE_LINES);
        return;
      }
      const fit = () => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const width = fold.clientWidth / rem;
        const height = fold.clientHeight / rem;
        const { min, max } = PLAYER_BUBBLE_LINES;
        // As large as the width allows, but never so large that the bubble's fewest lines don't fit.
        const zoom = Math.max(
          1,
          Math.min(width / PREVIEW_WIDTH_REM, height / (PREVIEW_FRAME_REM + min * BUBBLE_LINE_REM)),
        );
        const lines = Math.floor((height / zoom - PREVIEW_FRAME_REM) / BUBBLE_LINE_REM);
        this.previewZoom.set(Math.round(zoom * 100) / 100);
        this.previewLines.set(Math.max(BUBBLE_LINES, Math.min(max, lines)));
      };
      const observer = new ResizeObserver(fit);
      observer.observe(fold);
      onCleanup(() => observer.disconnect());
    });
    // Home › Gruppendiskussion › the recording ×; without a recording, the guide if there is one.
    // With a recording shown, "Gruppendiskussion" and the "×" both close it: back to the tiles.
    effect(() => {
      const guide = this.store.guide()?.title;
      const recording = this.recordingCrumb();
      const close = () => this.clearRecording();
      shell.crumbs.set([
        recording ? { label: 'Gruppendiskussion', action: close } : { label: 'Gruppendiskussion', link: '/' },
        ...(recording
          ? [{ label: recording, remove: { label: 'Aufzeichnung schließen', action: close } }]
          : guide
            ? [{ label: guide }]
            : []),
      ]);
    });
  }

  ngOnInit(): void {
    const recording = this.recordingRef()?.trim();
    const token = this.launchToken();
    // Signed in, with an entry choreo (a picked app's, or LEANSCOPE_CHOREO_SCENARIO_GUID): its
    // session reads the repository (the released recordings). Created now and started only with the
    // discussion (`prepare`), unless the app's session starts right away (`launchApp`).
    this.sessionComing =
      !this.isDemo() &&
      !token &&
      this.launch.mode() === 'login' &&
      (this.appPicked() || !!this.launch.choreoScenarioGuid());
    // The recordings to choose from (top bar, ⋮ menu), whatever is shown first.
    void this.loadRecordings();
    // `resetSession=1`: start the app's session over (also with a token this tab still holds,
    // e.g. coming back from the login that "Sitzung neu starten" asked for). Leaves the page.
    if (!this.isDemo() && this.launch.address()?.resetSession && this.auth.signedIn()) {
      void this.launcher.open();
      return;
    }
    if (this.isDemo()) {
      void this.loadDemo(this.demoName()!);
    } else if (recording && !this.launch.address()) {
      if (this.sessionComing) void this.discussion.prepare();
      // One that can't be read leaves the URL, so the page is the usual one again.
      void this.showRecording(recording).then((shown) => {
        if (shown) return;
        void this.router.navigate([], { queryParams: { recording: null }, queryParamsHandling: 'merge' });
      });
    } else {
      if (token) {
        this.ui.resetPosition();
        void this.followLaunched();
      } else if (this.appPicked()) {
        this.ui.resetPosition();
        void this.discussion.launchApp();
      } else if (this.sessionComing) {
        void this.discussion.prepare();
      }
    }
  }

  /**
   * Follows the session this tab holds a token for, once its config says it still runs. A token
   * can outlive its session (`404`/`410`): then a signed-in user launches the app again, which
   * resumes their session with a fresh token, and anyone else signs in first.
   */
  private async followLaunched(): Promise<void> {
    await this.launch.ready();
    const token = this.launch.sessionToken();
    if (token) return this.discussion.attach(token);
    if (!this.launch.expired()) return;
    if (this.launch.mode() === 'login' && this.appPicked()) return this.discussion.launchApp();
    void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
  }

  protected drop(event: { zone: DropZone; files: File[] }): void {
    // A .vtt brings the whole discussion along: it is shown as a recording, wherever it lands.
    const vtt = event.files.find((f) => /\.vtt$/i.test(f.name));
    if (vtt) {
      void vtt.text().then((text) => this.showVtt(text, vtt.name));
      return;
    }
    if (this.recorded()) {
      // The recording brings its own study: an offer dropped on top of it is simply ignored.
      if (event.zone === 'study-brief') return;
      this.notice.set(`Bei einer Aufzeichnung wird nichts eingelesen (${ZONE_LABEL[event.zone]}).`);
      return;
    }
    this.notice.set(null);
    // Documents answer the session's input slots: at once, or as soon as the session asks.
    this.slots.drop(event.zone, event.files);
  }

  protected async pickCast(event: { role: CastRole; guid: string }): Promise<void> {
    if (event.role === 'participants') return this.discussion.addParticipant(event.guid);
    this.discussion.pickModerator(event.guid);
    // The moderator is one persona: picking answers the slot when the session asks for it.
    if (this.discussion.askedCast() === 'moderator') await this.submitCast('moderator');
  }

  protected async submitCast(role: CastRole): Promise<void> {
    if (!(await this.discussion.submitCast(role))) {
      this.notice.set(this.discussion.error() ?? 'Die Auswahl wurde nicht angenommen.');
    }
  }

  protected dismissJob(id: number): void {
    this.slots.dismiss(id);
  }

  protected startDiscussion(): void {
    this.ui.resetPosition();
    void this.discussion.start();
  }

  /** The accent Play button: starts the discussion (playing one back comes back later). */
  protected play(): void {
    if (!this.hasClips()) return this.startDiscussion();
    // In the hub, ▶ is the play task: the session follows in the background (`/speak` works
    // in any state, so playback does not wait for it).
    if (this.inHub()) this.hub.enter('play');
    this.morph(() => this.player.play());
  }

  /**
   * A comment pill, or a click into the comments row: opens the phrase's comments (read with the
   * recording; read on their own only if that failed). In the hub, commenting is the
   * comment task: the session follows in the background (the routes work in any task).
   */
  protected openComments(event: { guid: string; anchor: { top: number; bottom: number; left: number } }): void {
    const clip = this.transcript().clips.find((c) => c.guid === event.guid);
    if (!clip) return;
    this.commentAt.set({
      guid: clip.guid,
      speaker: `${clip.speakerName} · ${clockLabel(clip.start)}`,
      phrase: clip.text,
      anchor: event.anchor,
    });
    void this.comments.load(clip.guid);
    if (this.inHub() && !this.player.open()) this.hub.enter('comment');
  }

  protected closePlayer(): void {
    if (!this.player.open()) return;
    if (this.inHub()) this.hub.enter('hub');
    this.morph(() => this.player.close());
  }

  /** Changes the layout as a view transition: the theme fades, the preview grows or shrinks. */
  private morph(change: () => void): void {
    if (typeof document.startViewTransition !== 'function') return change();
    document.startViewTransition(() => {
      change();
      return new Promise<void>((done) => afterNextRender(() => done(), { injector: this.injector }));
    });
  }

  protected moveStimulus(stimulus: Pick<Stimulus, 'guid' | 'start' | 'end'>): void {
    this.store.placeStimulus(stimulus);
  }

  /** Asks for a .vtt file and shows it as a recording. */
  protected pickVtt(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vtt,text/vtt';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file) void file.text().then((text) => this.showVtt(text, file.name));
    });
    input.click();
  }

  /**
   * Shows the discussion or its analysis; a player running stops on the way out. In the hub the
   * tab is the analysis task's control: the session enters it once a recording is picked (its
   * need waits for one), and leaves it for the hub on the way back to the discussion. The tab
   * points there at once and says that the session is on its way (`hub.syncing`); if the session
   * does not follow, it is back where the session is (`hub.stuck`).
   */
  protected show(view: 'discussion' | 'analysis'): void {
    if (view !== 'discussion' && this.player.open()) this.closePlayer();
    this.localView.set(view);
    if (!this.inHub()) return;
    if (view === 'analysis' && this.hub.pick()) this.hub.enter('analysis');
    if (view === 'discussion' && this.hub.shown() === 'analysis') this.hub.enter('hub');
  }

  /** From the analysis without a recording: to the discussion, where the hub offers the recordings. */
  protected pickForAnalysis(): void {
    this.show('discussion');
  }

  /** Opens the list of the repository's recordings, read anew; in the hub, heads for browse. */
  protected openRecordingPicker(): void {
    if (this.inHub()) {
      void this.loadRecordings();
      this.clearRecording();
      return;
    }
    this.pickerOpen.set(true);
    void this.loadRecordings();
  }

  /**
   * The hub session can no longer read its repository (reads still fail after the retries):
   * its read access ran out. Starting it over (`restartSession`) is the way out.
   */
  protected readonly unreachable = signal(false);
  /**
   * The hub's session is over after it ran (ended, e.g. at its fixed expiry, or lost its
   * connection): nothing answers its picks any more, and starting it over is the way out.
   */
  protected readonly sessionOver = computed(() => {
    if (!this.inHub()) return false;
    const state = this.discussion.state();
    return state === 'ended' || state === 'error';
  });
  protected readonly launcher = inject(AppLauncher);
  private readonly auth = inject(LeanScopeAuthService);

  /** Notes a failed read: one the session can no longer make offers to start it over. */
  private noteReadFailure(err: unknown): void {
    if (this.launch.address() && isUnreachableRead(err)) this.unreachable.set(true);
  }

  /**
   * Starts the app's session over: deletes the user's own session of the app and launches it
   * again, which leaves the page for the new session's address. The pick is gone with it.
   */
  protected async restartSession(): Promise<void> {
    const target = this.launcher.addressTarget();
    if (!target) return;
    const { choreo: _choreo, ...app } = target;
    const restart: LaunchTarget = { ...app, resetSession: true };
    // Starting over needs the user's login (a launch token alone may not): sign in first, and
    // come back to the address that starts over (`resetSession=1`, see `ngOnInit`).
    if (!this.auth.signedIn()) return this.signInToRestart(restart);
    const leaving = await this.launcher.open(restart);
    if (!leaving && !this.auth.signedIn()) this.signInToRestart(restart);
  }

  /** To the login, back to the app's address with `resetSession=1` afterwards. */
  private signInToRestart(target: LaunchTarget): void {
    const params = {
      ...appAddressParams({
        repositoryId: Number(target.repositoryId),
        app: target.app,
        supportMode: target.supportMode,
      }),
      [APP_URL_PARAMS.resetSession]: '1',
    };
    const returnUrl = this.router.serializeUrl(this.router.createUrlTree(['/'], { queryParams: params }));
    void this.router.navigate(['/login'], { queryParams: { returnUrl } });
  }

  /** Out of an app that could not start: to the app resources the user reaches. */
  protected toApps(): void {
    void this.router.navigate(['/apps'], { queryParams: supportModeParams(this.supportMode()) });
  }

  /** Reads the released recordings again, after they could not be read. */
  protected reloadRecordings(): void {
    this.recordings.set(null);
    void this.loadRecordings();
  }

  /**
   * Reads which recordings are released: the published query `released-recordings`, run through
   * the session (launched, or the entry choreo's one the app created). Without one, none.
   */
  private async loadRecordings(): Promise<void> {
    this.recordingsError.set(null);
    if (!this.canRead()) {
      this.recordingsError.set('Ohne Sitzung ist kein Repository verbunden.');
      return;
    }
    try {
      const { released } = await this.resources.guidsOf({ released: RELEASED_QUERY_KEY });
      this.recordings.set(releasedFromQuery(await this.run(released, {})));
    } catch (err) {
      this.noteReadFailure(err);
      this.recordingsError.set(`Die Aufzeichnungen konnten nicht gelesen werden: ${reason(err)}`);
    }
  }

  /**
   * Shows the recording picked. In the hub it answers the browse task too, and the session keeps
   * the pick (the address does not); elsewhere the URL keeps it.
   */
  protected async pickRecording(guid: string): Promise<void> {
    this.pickerOpen.set(false);
    if (this.inHub()) {
      this.recordingClosed.set(false);
      this.hub.pickVia(guid);
    }
    if (!(await this.showRecording(guid)) || this.launch.address()) return;
    void this.router.navigate([], { queryParams: { recording: guid }, queryParamsHandling: 'merge' });
  }

  /**
   * Takes the repository recording away again, with all it brought (turns, cast, guide, stimuli):
   * the page is the one for a discussion of its own again.
   */
  protected clearRecording(): void {
    if (this.inHub()) {
      console.info('[hub] recording closed: back to the recordings to pick from');
      this.recordingClosed.set(true);
    }
    this.unloadRecording();
    // In the hub, closing it leaves play or comment (in the background); the page offers the
    // recordings again. The session keeps its pick until another is answered. A session that
    // asks for a recording already is where this page is: nothing to leave.
    if (this.inHub() && this.hub.running() !== 'browse') this.hub.enter('hub');
    // The app's address belongs to the session (`choreo=` follows it): left alone in the hub.
    if (!this.launch.address()) {
      void this.router.navigate([], { queryParams: { recording: null }, queryParamsHandling: 'merge' });
    }
  }

  /** Takes the recording shown (or on its way) off the page; the session is not asked. */
  private unloadRecording(): void {
    this.opening += 1;
    this.recording += 1;
    this.loadingRecording.set(null);
    this.guideLoading.set(false);
    this.pickerOpen.set(false);
    if (this.player.open()) this.player.close();
    this.notice.set(null);
    this.ui.resetPosition();
    this.recordedTitle.set(null);
    this.discussion.clearRecorded();
    this.store.load(EMPTY_STUDY);
  }

  /**
   * Shows a recorded discussion of the connected repository, read from its scenario's steps;
   * false (with a notice) when it can't be read.
   */
  private async showRecording(guid: string): Promise<boolean> {
    const run = ++this.opening;
    const settled = () => {
      if (run === this.opening) this.loadingRecording.set(null);
    };
    this.loadingRecording.set(guid);
    try {
      if (!this.canRead()) throw new Error('Ohne Sitzung ist kein Repository verbunden.');
      const recording = await loadRecording(guid, this.run, await this.queries());
      if (run !== this.opening) return false;
      // Shown at once; the sign stays until its portraits, guide and stimuli are there too.
      void this.showImported(recording).finally(settled);
      return true;
    } catch (err) {
      settled();
      this.noteReadFailure(err);
      if (run === this.opening) {
        this.notice.set(`Die Aufzeichnung konnte nicht aus dem Repository gelesen werden: ${reason(err)}`);
      }
      return false;
    }
  }

  private async loadDemo(name: string): Promise<void> {
    const path = DEMO_FILES[name];
    if (!path) {
      this.notice.set(`Unbekannte Demo „${name}“. Verfügbar: ${Object.keys(DEMO_FILES).join(', ')}.`);
      return;
    }
    // `?recording=<guid>` on top of a demo: that recording, with the demo's file as the fallback.
    const recording = this.recordingRef()?.trim();
    if (recording && (await this.showRecording(recording))) return;
    try {
      const response = await fetch(new URL(path, document.baseURI));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await this.showVtt(await response.text(), path);
    } catch (err) {
      this.notice.set(`Die Demo konnte nicht geladen werden: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Shows a self-contained .vtt as a recording; false (with a notice) when it can't be read. */
  private async showVtt(text: string, fileName: string): Promise<boolean> {
    let imported: ImportedDiscussion;
    try {
      imported = fromWebVtt(text, { moderatorRefs: await this.repositoryModerators(text) });
    } catch (err) {
      this.notice.set(`${fileName} konnte nicht gelesen werden: ${err instanceof Error ? err.message : err}`);
      return false;
    }
    // A file replaces a repository recording still on its way, and its place in the URL.
    this.opening += 1;
    this.loadingRecording.set(null);
    if (this.recordingRef()) {
      void this.router.navigate([], { queryParams: { recording: null }, queryParamsHandling: 'merge' });
    }
    void this.showImported(imported);
    return true;
  }

  /** Shows a recording (from a file or the repository) and fills it in from its repository. */
  private showImported(imported: ImportedDiscussion): Promise<void> {
    this.notice.set(null);
    this.ui.resetPosition();
    this.recordedTitle.set(imported.title);
    this.store.load(imported.study);
    this.discussion.showRecorded(imported.transcript, imported.moderator);
    return this.connectRecording(imported);
  }

  /**
   * The moderator by the repository, for a file that names none itself: whoever of its personas
   * has the Group Role `Moderator` there. Empty when the file names one, nobody is signed in, or
   * the repository doesn't answer; `fromWebVtt` then says what is missing.
   */
  private async repositoryModerators(text: string): Promise<string[]> {
    try {
      const cast = vttCast(text);
      if (cast.namesModerator || !cast.personaRefs.length || !this.canRead()) return [];
      return moderatorRefsFromPersonas(await this.readPersonas(cast.personaRefs));
    } catch {
      return [];
    }
  }

  /**
   * Fills the recording in from its repository: portraits and profiles of its personas
   * (❓Personas by guid; a repository recording brought them along), the stimuli it names by
   * `resourceRef` at their public image URL (❓Resources by guid; a repository recording's already
   * have one), and the guide it names under `sources` when it brings none itself (the source's own
   * `text`, else ❓Resources by guid). Its turns are then assigned to that guide's questions by
   * their words (`matchQuestions`). Without a credential, or when the repository doesn't answer,
   * the recording stays as the file has it.
   */
  private async connectRecording(imported: ImportedDiscussion): Promise<void> {
    const run = ++this.recording;
    // A file's own guide (and its tags) wins; `sources` only fills the gap.
    const sources = imported.study.guide ? [] : imported.sources;
    const unread = imported.files.filter((f) => !f.url);
    if (!this.canRead()) {
      const kept = [
        ...(unread.length ? [`${unread.length} Stimuli`] : []),
        ...(sources.length ? ['Leitfaden'] : []),
      ];
      if (kept.length) {
        this.notice.set(`Ohne Sitzung nicht aus dem Repository geladen: ${kept.join(', ')}.`);
      }
      this.guideLoading.set(false);
      return;
    }
    this.guideLoading.set(sources.length > 0);
    const brought = (imported as RepositoryRecording).personaRows;
    const ownGuide = sources.length ? guideFromSources(sources) : null;
    const [personas, files, guideRead] = await Promise.allSettled([
      brought
        ? Promise.resolve(toRepositoryPersonas({ uxmData: { personas: brought } }))
        : imported.personaRefs.length
          ? this.readPersonas(imported.personaRefs).then((rows) => toRepositoryPersonas({ uxmData: { personas: rows } }))
          : Promise.resolve([]),
      this.readResources(unread.map((f) => f.resourceRef ?? '')).then((rows) => withPublicImages(imported.files, rows)),
      // A repository recording brings its guide's text along; only a file's `sources` need the query.
      sources.length && !ownGuide
        ? this.readResources(sources.map((s) => s.resourceRef)).then((rows) =>
            toRepositoryGuide({ uxmData: { resources: rows } }, sources),
          )
        : Promise.resolve(ownGuide),
    ]);
    const loaded = files.status === 'fulfilled' ? files.value : imported.files.filter((f) => !!f.url);
    if (run !== this.recording) return;
    this.guideLoading.set(false);

    const found = personas.status === 'fulfilled' ? personas.value : [];
    const guide = guideRead.status === 'fulfilled' ? guideRead.value : null;
    const study = withRepositoryPersonas(imported.study, found);
    this.store.load({ ...study, ...(guide ? { guide } : {}), stimuli: [...study.stimuli, ...loaded] });
    if (guide) {
      // The stimuli as the file places them: a file that did not load still says what was on screen.
      const shown = [...imported.study.stimuli, ...imported.files];
      // A repository recording's steps name their topic: the turn can only open one of its questions.
      const topics = imported.topics ? topicQuestions(imported.topics, guide) : undefined;
      this.discussion.setRecorded(matchQuestions(imported.transcript, guide, shown, topics));
    }
    this.discussion.setModeratorImage(repositoryImageOf(imported.moderator.guid, imported.moderator.imageUrl, found));
    this.discussion.setModeratorColor(repositoryColorOf(imported.moderator.guid, imported.moderator.color, found));
    // A stand-in moderator (nobody has the Group Role) shows their own role, e.g. a tester's.
    this.discussion.setModeratorRole(imported.moderator.assumed ? repositoryRoleOf(imported.moderator.guid, found) : null);

    const failed = [
      ...(personas.status === 'rejected' ? [`Personas: ${reason(personas.reason)}`] : []),
      ...(loaded.length < imported.files.length ? [`${imported.files.length - loaded.length} Stimuli nicht geladen`] : []),
      ...(guideRead.status === 'rejected' ? [`Leitfaden: ${reason(guideRead.reason)}`] : []),
      ...(guideRead.status === 'fulfilled' && sources.length && !guide ? ['Leitfaden ohne Text'] : []),
    ];
    if (failed.length) this.notice.set(`Aus dem Repository: ${failed.join('; ')}.`);
  }

  protected exportVtt(): void {
    const transcript = this.transcript();
    const title = this.recordedTitle() ?? this.study().guide?.title ?? 'Gruppendiskussion';
    const vtt = toSelfContainedVtt({
      title,
      study: this.study(),
      transcript,
      moderator: {
        guid: transcript.clips.find((c) => c.moderator)?.speakerGuid ?? 'moderation',
        name: this.discussion.moderatorName(),
        imageUrl: this.discussion.moderatorImage(),
        color: this.discussion.moderatorColor(),
      },
    });
    const blob = new Blob([vtt], { type: 'text/vtt' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'transkript'}.vtt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
}

function reason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
