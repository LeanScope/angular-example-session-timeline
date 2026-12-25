import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { LsChatComposer, LsChatExamples, LsChatExamplesDrawer } from '@leanscope/app-kit-angular/chat';
import { DsButton, DsIcon, DsLoadingLine, DsMarkdown, DsSkeleton } from '@leanscope/app-kit-angular/design-system';
import { LeanScopeSessionBinding } from '@leanscope/app-kit-angular/binding';
import { AnalysisState } from '../state/analysis';
import { QUESTION_SLOT } from '../state/session-areas';

/** Said under the welcome when the session says nothing of its own. */
const INTRO =
  'Frag nach Themen, Stimmungen oder einzelnen Personen. Die Antworten stützen sich auf Zitate aus der Aufnahme.';

/**
 * The "Analyse" tab: ask questions about the recording picked and read the session's
 * qualitative answers (themes and quotes, no charts). Driven by the hub session's
 * 🔎 Aufnahme befragen task (`AnalysisState` and the session binding, both provided by the page).
 *
 * Laid out as the Fragen tab of the mindline data dashboard: one centred reading column, a
 * welcome with example questions while nothing is asked, a card per answer, a card while the
 * session works on one, and the field at the bottom with "Beispielfragen" and
 * "Verlauf leeren / wiederherstellen" above it.
 */
@Component({
  selector: 'app-analysis-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsButton, DsIcon, DsMarkdown, DsSkeleton, DsLoadingLine, LsChatComposer, LsChatExamples, LsChatExamplesDrawer],
  template: `
    @if (!analysis.recording() && !inTask()) {
      <!-- No recording known, and the session is not in the task: one is picked first. A session
           that is in the task is asked, whatever the page knows of its recording. -->
      <div class="empty">
        <ds-icon name="chart" />
        <p>Wähle zuerst eine Aufnahme, dann kannst du ihr Fragen stellen.</p>
        <button ds-button variant="secondary" type="button" (click)="pickRecording.emit()">Aufnahme wählen</button>
      </div>
    } @else {
      <div class="stream" aria-live="polite">
        @if (welcome()) {
          <div class="welcome">
            <h1>Was möchtest du über die Aufnahme herausfinden?</h1>
            <p>{{ intro() }}</p>
            @if (analysis.examples().length) {
              <ls-chat-examples [examples]="analysis.examples()" [enabled]="analysis.canAsk()" (pick)="useExample($event)" />
            }
          </div>
        }

        @for (turn of answered(); track turn.id) {
          <article #turn class="card" animate.enter="card-enter">
            <p class="q"><ds-icon name="spark" /> {{ turn.question }}</p>
            <ds-markdown class="answer" [text]="turn.answer ?? ''" />
          </article>
        }

        @if (thinking(); as turn) {
          <div #turn class="thinking" animate.enter="card-enter">
            <p class="q"><ds-icon name="spark" /> {{ turn.question }}</p>
            <p class="activity">
              <ds-loading-line /> {{ analysis.activity() ?? 'Die Aufnahme wird gelesen' }} …
              <span class="elapsed">{{ elapsed() }} s</span>
            </p>
            <ds-skeleton />
          </div>
        }
      </div>

      <div class="ask">
        @if (examplesOpen()) {
          <ls-chat-examples-drawer
            class="examples"
            animate.enter="card-enter"
            [examples]="analysis.examples()"
            [enabled]="analysis.canAsk()"
            (pick)="useExample($event)"
            (closed)="examplesOpen.set(false)"
          />
        }
        <div class="ask-tools">
          <div class="tools-start">
            @if (!welcome() && analysis.examples().length) {
              <button ds-button variant="secondary" size="sm" type="button" [attr.aria-expanded]="examplesOpen()"
                (click)="examplesOpen.set(!examplesOpen())">
                <ds-icon name="spark" /> Beispielfragen
              </button>
            }
          </div>
          <div class="tools-center">
            @if (analysis.canRestore()) {
              <button ds-button variant="ghost" size="sm" type="button"
                title="Die eben entfernten Antworten wieder anzeigen" (click)="analysis.restore()">
                <ds-icon name="refresh" /> Verlauf wiederherstellen
              </button>
            } @else if (analysis.canClear()) {
              <button ds-button variant="ghost" size="sm" type="button"
                title="Alle Antworten aus dem Verlauf entfernen" (click)="clear()">
                <ds-icon name="trash" /> Verlauf leeren
              </button>
            }
          </div>
        </div>
        <ls-chat-composer
          [(text)]="draft"
          [enabled]="analysis.canAsk()"
          [max]="analysis.maxLength()"
          label="Deine Frage zur Aufnahme"
          placeholder="Was möchtest du über die Aufnahme wissen?"
          busyPlaceholder="Einen Moment …"
          sendLabel="Frage senden"
          (ask)="send($event)"
        />
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: var(--space-5);
      min-height: 0;
      overflow: auto;
      padding: var(--space-6) clamp(var(--space-5), 5vw, var(--space-8)) 0;
    }
    :host > * {
      width: 100%;
      max-width: 52rem;
      margin-inline: auto;
    }
    .empty {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      padding-block: var(--space-8);
      color: var(--color-muted);
      text-align: center;
    }
    .empty p {
      margin: 0;
    }
    .stream {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }
    .welcome {
      padding-top: var(--space-6);
    }
    .welcome h1 {
      margin: 0 0 var(--space-2);
      font-size: var(--text-xl);
      letter-spacing: -0.01em;
    }
    .welcome p {
      margin: 0 0 var(--space-5);
      color: var(--color-muted);
    }
    .card,
    .thinking {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-5);
      border-radius: var(--radius-lg);
      scroll-margin-top: var(--space-5);
    }
    .card {
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      box-shadow: var(--elevation-1);
    }
    .thinking {
      border: 1px dashed var(--color-border);
    }
    .q {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      margin: 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .q ds-icon {
      flex: none;
      color: var(--color-accent);
    }
    .answer {
      display: block;
    }
    .answer ::ng-deep blockquote {
      margin: 0 0 var(--space-3);
      padding-left: var(--space-3);
      border-left: 3px solid var(--color-border);
      color: var(--color-muted);
    }
    .activity {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      margin: 0;
      color: var(--color-accent);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .activity ds-loading-line {
      height: 1em;
    }
    .elapsed {
      margin-left: auto;
      color: var(--color-muted);
      font-variant-numeric: tabular-nums;
      font-weight: 400;
    }
    .ask {
      position: sticky;
      bottom: 0;
      margin-top: auto;
      padding: var(--space-4) 0 var(--space-5);
      background: linear-gradient(to bottom, transparent, var(--color-bg) 35%);
    }
    .ask-tools {
      /* Three columns, so the middle button stays centred whether or not the others show. */
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: var(--space-2);
      align-items: center;
      margin-bottom: var(--space-2);
    }
    .examples {
      margin-bottom: var(--space-3);
    }
    .card-enter {
      animation: card-enter var(--motion-slow) var(--ease-spring);
    }
    @keyframes card-enter {
      from {
        opacity: 0;
        transform: translateY(var(--space-4)) scale(0.98);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .card-enter {
        animation: none;
      }
    }
  `,
})
export class AnalysisPanel {
  private readonly binding = inject(LeanScopeSessionBinding);
  protected readonly analysis = inject(AnalysisState);
  /** The session runs the analysis task. */
  protected readonly inTask = computed(() => this.binding.sessionArea() === 'analysis');

  /** No recording is picked yet: the page opens its recordings to pick from. */
  readonly pickRecording = output<void>();

  private readonly askBar = viewChild(LsChatComposer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly turnCards = viewChildren('turn', { read: ElementRef });
  protected readonly draft = signal('');
  protected readonly examplesOpen = signal(false);

  /** The answers that came. */
  protected readonly answered = computed(() => this.analysis.turns().filter((t) => t.answer !== null));
  /** The question the session works on, if any. */
  protected readonly thinking = computed(() => this.analysis.turns().find((t) => t.answer === null) ?? null);
  /** Nothing is asked yet (or the history was cleared): the welcome shows. */
  protected readonly welcome = computed(() => !this.analysis.turns().length);
  /** What the task said when it asked for the first question (its script), else a hint. */
  protected readonly intro = computed(() => {
    // Only what it said with a form of its own: a choice's line is about the choice.
    const ask = this.binding.slot(QUESTION_SLOT).ask();
    return (ask?.via === 'field' ? ask.question.question?.trim() : '') || INTRO;
  });

  /**
   * The turn the view follows: the question in progress, else the latest answer; `null` when
   * nothing is shown. By the question while in progress: its id changes when its step comes in.
   */
  private readonly latest = computed(() => {
    const thinking = this.thinking();
    if (thinking) return `q:${thinking.question}`;
    return this.answered().at(-1)?.id ?? null;
  });

  /** Seconds since the session began to work on the question shown as thinking. */
  protected readonly elapsed = signal(0);

  constructor() {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    effect(() => {
      // By its question: it keeps its time when its step comes in and its id changes.
      const id = this.thinking()?.question;
      untracked(() => {
        stop();
        this.elapsed.set(0);
        if (id === undefined) return;
        const start = Date.now();
        timer = setInterval(() => this.elapsed.set(Math.round((Date.now() - start) / 1000)), 1000);
      });
    });
    inject(DestroyRef).onDestroy(stop);
    this.followLatest();
    // Once the welcome is gone, its examples sit in the drawer; with no answers left it is closed.
    effect(() => {
      if (this.welcome()) untracked(() => this.examplesOpen.set(false));
    });
  }

  /**
   * Keeps the latest turn in view. The history first shown (opening the tab, a reload) lands at
   * its end; after that, a new question and then its answer scroll to their top, so a long answer
   * reads from its beginning.
   */
  private followLatest(): void {
    let followed: string | null | undefined;
    afterRenderEffect(() => {
      const latest = this.latest();
      const cards = this.turnCards();
      if (latest === followed) return;
      const first = !followed;
      followed = latest;
      const card = cards.at(-1)?.nativeElement as HTMLElement | undefined;
      if (latest === null || !card) return;
      const host = this.host.nativeElement;
      if (first && this.answered().length > 1) {
        host.scrollTop = host.scrollHeight;
        return;
      }
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /** An example goes into the field, not to the session: it can still be changed. */
  protected useExample(text: string): void {
    this.draft.set(text);
    this.examplesOpen.set(false);
    this.askBar()?.focus();
  }

  protected clear(): void {
    this.examplesOpen.set(false);
    this.analysis.clear();
  }

  protected async send(text: string): Promise<void> {
    this.examplesOpen.set(false);
    if (!(await this.analysis.ask(text))) this.draft.set(text);
  }
}
