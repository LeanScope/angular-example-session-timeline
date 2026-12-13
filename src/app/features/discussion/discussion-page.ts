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
import { RepositoryResourcesService } from '../../leanscope/repository-resources.service';
import { LeanScopeLaunch } from '../../leanscope/leanscope-launch.service';
import { SupportWidget } from '../../leanscope/ui/support-widget';
import { APP_ENV, missingAppEnv } from '../app-env';
import { AnalysisService, MAX_QUESTION } from '../analysis/state/analysis.service';
import { AnalysisView } from '../analysis/ui/analysis-view';
import { ShellContext, type ShellStatus } from '../shell/shell-context';
import { arrangeBlocks } from './model/arrangement';
import { EMPTY_STUDY, type GuideQuestion, type Stimulus, type Study } from './model/study.model';
import { toSelfContainedVtt } from './model/vtt-export';
import { fromWebVtt, vttCast, type ImportedDiscussion } from './model/vtt-import';
import { moderatorRefsFromPersonas } from './model/actor-traits';
import { withPublicImages } from './model/repository-stimuli';
import { guideFromSources, toRepositoryGuide } from './model/repository-guide';
import { matchQuestions } from './model/question-match';
import {
  readResources,
  requireRecordingQueries,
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
import { ReleasedRecordingsService } from './state/released-recordings.service';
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
import { PlayerService } from './player/player.service';
import { PlayerStrip } from './player/player-strip';
import { SpeechQueue } from './player/speech-queue';
import { PanelroomPreview } from './preview/panelroom-preview';
import { QuestionSidebar } from './sidebar/question-sidebar';
import { DiscussionUiState, type DiscussionView } from './state/discussion-ui.state';
import { DiscussionService } from './state/discussion.service';
import { IngestService, ZONE_LABEL, type DropZone } from './state/ingest.service';
import { SlotService } from './state/slot.service';
import { StudyStore } from './state/study.store';
import { StudyView } from './study/study-view';
import { MultitrackTimeline, type TimelineCast } from './timeline/multitrack-timeline';
import type { CastRole } from './model/slots';
import { DEMO_FILES, demoNameOf } from './demo';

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
 * The MVP's one screen: the study's documents ("Studie") and the simulated group discussion
 * ("Diskussion") as a multitrack timeline with the guide in the sidebar.
 *
 * `?demo` (or `?demo=wahlplakate`) shows a recorded discussion from a self-contained WebVTT in
 * `public/demo/`, so the screen can be tried before the ingest choreo and the study query exist in
 * the repository. "Transkript importieren" shows any such file the same way.
 */
@Component({
  selector: 'app-discussion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnalysisView,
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
    StudyView,
  ],
  providers: [
    StudyStore,
    IngestService,
    DiscussionService,
    DiscussionUiState,
    SlotService,
    SpeechQueue,
    PlayerService,
    AnalysisService,
  ],
  host: {
    '[class.player-mode]': 'player.open()',
    '[attr.data-theme]': "player.open() ? 'dark' : null",
    '(document:keydown.escape)': 'closePlayer()',
  },
  templateUrl: './discussion-page.html',
  styleUrl: './discussion-page.scss',
})
export class DiscussionPage implements OnInit {
  /** `?view=study|discussion|analysis`; without it the app opens in the study view. */
  readonly view = input<DiscussionView | undefined>();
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
   * `/<repositoryId>/<appGuid>`: the app resource (Custom Agentic Session App) to run. Without a
   * session from LeanScope, the page starts that app's session itself.
   */
  readonly appGuid = input<string | undefined>();
  /**
   * `?recording=<scenario guid>`: a recorded discussion of the connected repository (a
   * `Conversation` scenario), read from its steps. No `.vtt` is involved.
   */
  readonly recordingRef = input<string | undefined>(undefined, { alias: 'recording' });
  /** `?theme=` and `?themeMode=` from LeanScope: the chat widget is shown in the same theme. */
  readonly theme = input<string | undefined>();
  readonly themeMode = input<string | undefined>();

  private readonly router = inject(Router);
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly launch = inject(LeanScopeLaunch);
  /** The session LeanScope opened the app for, if it did. */
  private readonly launchToken = computed(
    () => this.launch.sessionToken() ?? (this.sessionToken()?.trim() || undefined),
  );
  private readonly env = inject(APP_ENV);
  protected readonly store = inject(StudyStore);
  protected readonly ingest = inject(IngestService);
  protected readonly discussion = inject(DiscussionService);
  protected readonly ui = inject(DiscussionUiState);
  protected readonly slots = inject(SlotService);
  protected readonly player = inject(PlayerService);
  private readonly injector = inject(Injector);
  private readonly previewFold = viewChild<ElementRef<HTMLElement>>('previewFold');
  private readonly widget = inject(SupportWidget);
  protected readonly resources = inject(RepositoryResourcesService);
  private readonly released = inject(ReleasedRecordingsService);
  /** Runs a published query on whichever credential reaches the repository. */
  private readonly run: RunPublished = (query, variables) => this.resources.run(query, variables);

  /** The recording queries (APP_RECORDING_*_QUERY_GUID); throws naming the missing settings. */
  private queries(): RecordingQueries {
    return requireRecordingQueries(this.env.recordingQueries);
  }

  /** Resources by guid; nothing to read needs no query (and no setting). */
  private async readResources(guids: readonly string[]): Promise<ResourceRow[]> {
    if (!guids.some((g) => g.trim())) return [];
    return readResources(this.run, this.queries().resources, guids);
  }

  /** Personas by guid, as rows. */
  private async readPersonas(guids: readonly string[]): Promise<PersonaRow[]> {
    return rowsOf<PersonaRow>(await this.run(this.queries().personas, { guids }), 'personas');
  }
  /** Bumped per recording, so a slow repository answer never lands on the next one. */
  private recording = 0;
  /** The recording's guide is being read from its repository. */
  protected readonly guideLoading = signal(false);
  /**
   * Signed in without a session LeanScope launched: the entry choreo's session is created with
   * the page (launched, or only prepared), and the released recordings come with it.
   */
  private sessionComing = false;
  /** The picker of the repository's recordings: open, its list (`null` while read), its error. */
  protected readonly pickerOpen = signal(false);
  protected readonly recordings = signal<RecordingEntry[] | null>(null);
  protected readonly recordingsError = signal<string | null>(null);
  /** The scenario guid of the repository recording shown, if it is one. */
  protected readonly shownRecording = computed(() => this.transcript().scenarioGuid);
  /** The repository recording being read (its steps, then its personas, guide and stimuli). */
  protected readonly loadingRecording = signal<string | null>(null);
  /** Bumped per repository recording asked for, so a slow one never replaces a later choice. */
  private opening = 0;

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
  protected readonly currentView = computed<DiscussionView>(() => {
    const view = this.view();
    return view === 'discussion' || view === 'analysis' ? view : 'study';
  });
  /** The views with the guide in a sidebar on the left. */
  protected readonly withGuide = computed(() => this.currentView() !== 'study');
  private readonly analysisView = viewChild(AnalysisView);
  /** Follows a session LeanScope started; the app's own configuration is not needed for it. */
  protected readonly attached = computed(() => !this.isDemo() && !!this.launchToken());
  /** An app resource was picked: its session brings repository and choreo along. */
  private readonly appPicked = computed(() => !this.isDemo() && !!this.appGuid()?.trim());
  /** What a discussion of its own needs. The study (APP_* values) is optional. */
  protected readonly missing = computed(() =>
    this.recorded() || this.attached() || this.appPicked() ? [] : missingConfig(this.config),
  );
  /**
   * The ingest choreo (APP_INGEST_CHOREO_GUID, APP_STUDY_QUERY_GUID) reads documents into the
   * repository. Without it, documents go to the discussion's input slots: they are handed over
   * when the session asks for them (held until then, also before the session runs).
   */
  private readonly ingestReady = computed(() => missingAppEnv(this.env).length === 0);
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
    if (this.discussion.state() === 'error' || this.store.error()) return 'error';
    if (this.discussion.running() || this.ingest.busy() || this.store.loading()) return 'thinking';
    return this.study().guide || this.transcript().clips.length ? 'ready' : 'idle';
  });
  protected readonly status = computed<ShellStatus & { title: string | null }>(() => {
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
  protected readonly jobsOf = (zone: DropZone) => [
    ...this.slots.jobsOf(zone),
    ...this.ingest.jobsOf(zone),
  ];
  /** The status lines of all documents, read in or handed to the session. */
  protected readonly jobs = computed(() => [...this.ingest.jobs(), ...this.slots.jobs()]);
  /** The zone whose document the session asks for, for the "Studie" view to highlight. */
  protected readonly askedZone = computed(() => {
    const place = this.slots.asked();
    return place?.kind === 'zone' ? { zone: place.zone, text: this.slots.askedText() } : null;
  });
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
  /** The accent Play button starts the discussion; once there are phrases, it plays them. */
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
   * app has no place for, and there is no chat widget that shows it.
   */
  protected readonly showQuestion = computed(
    () => !!this.discussion.pendingQuestion() && !this.slots.asked() && !this.widget.available,
  );

  constructor() {
    // The breadcrumb of the app shell (if there is one): Home › Gruppendiskussion › <guide>.
    const shell = this.shell;
    effect(() => shell.status.set(this.status()));
    // Signed in, the entry choreo's session comes a moment after the page (`launchApp`,
    // `prepare`). Its first `inventory` event says which recordings are released, so read them
    // once it is there; if it can't be created, say so instead of loading forever.
    effect(() => {
      const controllerUrl = this.discussion.session.session()?.controllerUrl;
      const failed = this.discussion.session.state() === 'error' && !controllerUrl;
      untracked(() => {
        if (this.launch.controllerUrl()) return;
        if (controllerUrl) void this.loadRecordings();
        else if (failed && this.sessionComing && this.recordings() === null) {
          this.recordingsError.set(
            `Die freigegebenen Aufzeichnungen konnten nicht gelesen werden: ${this.discussion.session.error() ?? 'keine Sitzung'}`,
          );
        }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      shell.status.set(null);
      this.widget.hide();
    });
    // The session's chat (the director's questions, everything the app has no place for) shows
    // in the agent server's support widget.
    effect(() => {
      const session = this.discussion.session.session();
      // A prepared session (created only to read what it sends first) has nothing to say yet.
      if (!session?.sessionToken || this.recorded() || this.player.open() || this.discussion.prepared()) {
        return this.widget.hide();
      }
      // Attached: the theme LeanScope opened the app with. Own session: the one in its uiUrl.
      const fromUi = urlParams(session.uiUrl);
      this.widget.show(session.sessionToken, {
        theme: this.theme() ?? fromUi.get('theme'),
        themeMode: this.themeMode() ?? fromUi.get('themeMode'),
      });
    });
    // The minimized widget sits next to the place where the current question is answered.
    effect((onCleanup) => {
      const place = this.ui.askedPlace();
      this.currentView();
      if (!place) return this.widget.anchorTo(null);
      // The place renders after the view switch (and the timeline after its own effects).
      let frames = 0;
      let frame = 0;
      const find = () => {
        const element = document.querySelector<HTMLElement>(
          'app-drop-zone.asked .target, app-multitrack-timeline .vis-label.asked',
        );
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
    effect(() => {
      const guide = this.store.guide()?.title;
      shell.crumbs.set([
        { label: 'Gruppendiskussion', link: '/' },
        ...(guide ? [{ label: guide }] : []),
      ]);
    });
  }

  ngOnInit(): void {
    const recording = this.recordingRef()?.trim();
    const token = this.launchToken();
    // Signed in, with an entry choreo (a picked app's, or LEANSCOPE_CHOREO_SCENARIO_GUID): its
    // session tells which recordings are released. Created now and started only with the
    // discussion (`prepare`), unless the app's session starts right away (`launchApp`).
    this.sessionComing =
      !this.isDemo() &&
      !token &&
      this.launch.mode() === 'login' &&
      (this.appPicked() || !!this.launch.choreoScenarioGuid());
    // The recordings to choose from ("Studie", ⋮ menu), whatever is shown first.
    void this.loadRecordings();
    if (this.isDemo()) {
      void this.loadDemo(this.demoName()!);
    } else if (recording) {
      if (this.sessionComing) void this.discussion.prepare();
      // One that can't be read leaves the URL, so the page is the usual one again.
      void this.showRecording(recording).then((shown) => {
        if (shown) return;
        void this.router.navigate([], { queryParams: { recording: null }, queryParamsHandling: 'merge' });
        void this.store.refresh();
      });
    } else {
      void this.store.refresh();
      if (token) {
        this.ui.resetPosition();
        void this.discussion.attach(token);
      } else if (this.appPicked()) {
        this.ui.resetPosition();
        void this.discussion.launchApp();
      } else if (this.sessionComing) {
        void this.discussion.prepare();
      }
    }
  }

  protected show(view: DiscussionView): void {
    void this.router.navigate([], {
      queryParams: { view: view === 'study' ? null : view },
      queryParamsHandling: 'merge',
    });
  }

  /** "Auswerten" on a guide question: a question about it goes into the analysis field. */
  protected analyseQuestion(q: GuideQuestion): void {
    const frame = (text: string) => `Wie haben die Teilnehmenden auf Frage ${q.code} („${text}“) reagiert?`;
    const room = MAX_QUESTION - frame('').length;
    const text = q.text.length > room ? `${q.text.slice(0, Math.max(0, room - 1)).trimEnd()}…` : q.text;
    this.analysisView()?.fill(frame(text));
  }

  protected drop(event: { zone: DropZone; files: File[] }): void {
    // A .vtt brings the whole discussion along: it is shown as a recording, wherever it lands.
    const vtt = event.files.find((f) => /\.vtt$/i.test(f.name));
    if (vtt) {
      void vtt.text().then(async (text) => {
        if (await this.showVtt(text, vtt.name)) this.show('discussion');
      });
      return;
    }
    if (this.recorded()) {
      // The recording brings its own study: an offer dropped on top of it is simply ignored.
      if (event.zone === 'study-brief') return;
      this.notice.set(`Bei einer Aufzeichnung wird nichts eingelesen (${ZONE_LABEL[event.zone]}).`);
      return;
    }
    this.notice.set(null);
    // Documents answer the session's input slots. Only without a session, and with the ingest
    // choreo set up, are they read into the repository instead.
    if (this.slots.active() || !this.ingestReady()) this.slots.drop(event.zone, event.files);
    else void this.ingest.drop(event.zone, event.files);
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
    this.ingest.dismiss(id);
    this.slots.dismiss(id);
  }

  protected startDiscussion(): void {
    this.ui.resetPosition();
    void this.discussion.start();
  }

  /** The accent Play button: starts the discussion, or opens player mode once there is something to hear. */
  protected play(): void {
    if (!this.hasClips()) return this.startDiscussion();
    this.morph(() => this.player.play());
  }

  protected closePlayer(): void {
    if (this.player.open()) this.morph(() => this.player.close());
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

  /** Opens the list of the repository's recordings, read anew. */
  protected openRecordingPicker(): void {
    this.pickerOpen.set(true);
    void this.loadRecordings();
  }

  /**
   * Reads which recordings are released: the entry choreo's session sends them in its first
   * `inventory` event. Without a session (signed in, nothing launched yet) nothing is released.
   */
  private async loadRecordings(): Promise<void> {
    this.recordingsError.set(null);
    if (!this.resources.available) {
      this.recordingsError.set('Ohne Anmeldung ist kein Repository verbunden.');
      return;
    }
    try {
      await this.launch.ready();
      const controllerUrl = this.launch.controllerUrl() ?? this.discussion.session.session()?.controllerUrl;
      if (!controllerUrl) {
        // The entry choreo's session is on its way (the effect above reads it then); else none comes.
        if (!this.sessionComing) this.recordings.set([]);
        return;
      }
      this.recordings.set(await this.released.read(controllerUrl));
    } catch (err) {
      this.recordingsError.set(`Die Aufzeichnungen konnten nicht gelesen werden: ${reason(err)}`);
    }
  }

  /** Shows the recording picked; from the timeline's menu it also switches to the discussion. */
  protected async pickRecording(guid: string, toDiscussion = true): Promise<void> {
    this.pickerOpen.set(false);
    if (!(await this.showRecording(guid))) return;
    void this.router.navigate([], {
      queryParams: { recording: guid, ...(toDiscussion ? { view: 'discussion' } : {}) },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Takes the repository recording away again, with all it brought (turns, cast, guide, stimuli):
   * the page is the one for a discussion of its own again.
   */
  protected clearRecording(): void {
    this.opening += 1;
    this.recording += 1;
    this.loadingRecording.set(null);
    this.guideLoading.set(false);
    if (this.player.open()) this.player.close();
    this.notice.set(null);
    this.ui.resetPosition();
    this.recordedTitle.set(null);
    this.discussion.clearRecorded();
    this.store.load(EMPTY_STUDY);
    void this.store.refresh();
    void this.router.navigate([], { queryParams: { recording: null }, queryParamsHandling: 'merge' });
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
      if (!this.resources.available) throw new Error('Ohne Anmeldung ist kein Repository verbunden.');
      const recording = await loadRecording(guid, this.run, this.queries());
      if (run !== this.opening) return false;
      // Shown at once; the sign stays until its portraits, guide and stimuli are there too.
      void this.showImported(recording).finally(settled);
      return true;
    } catch (err) {
      settled();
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
      if (cast.namesModerator || !cast.personaRefs.length || !this.resources.available) return [];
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
    if (!this.resources.available) {
      const kept = [
        ...(unread.length ? [`${unread.length} Stimuli`] : []),
        ...(sources.length ? ['Leitfaden'] : []),
      ];
      if (kept.length) {
        this.notice.set(`Ohne Anmeldung nicht aus dem Repository geladen: ${kept.join(', ')}.`);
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

/** The query parameters of a URL, empty for none or an invalid one. */
function urlParams(url: string | undefined): URLSearchParams {
  try {
    return new URL(url ?? '').searchParams;
  } catch {
    return new URLSearchParams();
  }
}

function reason(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
