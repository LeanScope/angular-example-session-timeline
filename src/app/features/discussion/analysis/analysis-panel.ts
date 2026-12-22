import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { DsButton, DsIcon, DsMarkdown } from '../../../design-system';
import { HUB_CHOICE_FIELD } from '../model/hub-choice';
import { AnalysisState } from '../state/analysis';
import { DiscussionService } from '../state/discussion.service';
import { HubViewState } from '../state/hub-view';
import { BusyLine } from '../ui/busy-line';

/** Said above the questions when the session says nothing of its own. */
const INTRO =
  'Frag nach Themen, Stimmungen oder einzelnen Personen. Die Antworten stützen sich auf Zitate aus der Aufnahme.';

/**
 * The "Analyse" tab: ask questions about the recording picked and read the session's
 * qualitative answers (themes and quotes, no charts). Driven by the hub session's
 * 🔎 Aufnahme befragen task (`AnalysisState`, `HubViewState`, both provided by the page).
 */
@Component({
  selector: 'app-analysis-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DsButton, DsIcon, DsMarkdown, BusyLine],
  template: `
    @if (!hub.pick() && hub.running() !== 'analysis') {
      <!-- No recording known, and the session is not in the task: one is picked first. A session
           that is in the task is asked, whatever the page knows of its recording. -->
      <div class="empty">
        <ds-icon name="chart" />
        <p>Wähle zuerst eine Aufnahme, dann kannst du ihr Fragen stellen.</p>
        <button ds-button variant="secondary" type="button" (click)="pickRecording.emit()">Aufnahme wählen</button>
      </div>
    } @else {
      <header>
        <h2>Fragen zur Aufnahme</h2>
        <p class="intro">{{ intro() }}</p>
      </header>

      @if (analysis.turns().length) {
        <ol class="turns" aria-live="polite">
          @for (turn of analysis.turns(); track $index) {
            <li>
              <p class="question">{{ turn.question }}</p>
              @if (turn.answer; as answer) {
                <ds-markdown class="answer" [text]="answer" />
              } @else {
                <app-busy-line label="Die Aufnahme wird gelesen …" />
              }
            </li>
          }
        </ol>
      }

      @if (entering()) {
        <app-busy-line label="Einen Moment …" />
      }

      <form (submit)="$event.preventDefault(); send()">
        <label for="analysis-question">Deine Frage</label>
        <textarea
          id="analysis-question"
          rows="3"
          [formControl]="question"
          [attr.maxlength]="analysis.maxLength()"
          placeholder="Wie haben die Teilnehmenden Kampagne 2 erlebt?"
          (keydown.enter)="onEnter($event)"
        ></textarea>
        <div class="actions">
          <span class="count">{{ question.value.length }} / {{ analysis.maxLength() }}</span>
          <button ds-button type="submit" [disabled]="!canSend()">
            <ds-icon name="send" /> Fragen
          </button>
        </div>
      </form>

      @if (hub.error(); as error) {
        <p class="error" role="alert">{{ error }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      gap: var(--space-5);
      width: min(48rem, 100%);
      margin-inline: auto;
      padding: var(--space-6) var(--space-5);
      overflow: auto;
    }
    .empty {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      padding-block: var(--space-8, 4rem);
      color: var(--color-muted);
      text-align: center;
    }
    header {
      display: grid;
      gap: var(--space-2);
    }
    h2,
    p {
      margin: 0;
    }
    .intro {
      color: var(--color-muted);
    }
    .turns {
      display: grid;
      gap: var(--space-5);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .turns li {
      display: grid;
      gap: var(--space-3);
    }
    .question {
      justify-self: end;
      max-width: 85%;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md, 0.75rem);
      background: var(--color-surface-sunken);
      font-weight: 600;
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
    form {
      display: grid;
      gap: var(--space-2);
    }
    label {
      font-size: var(--text-sm);
      color: var(--color-muted);
    }
    textarea {
      width: 100%;
      resize: vertical;
      font: inherit;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface, transparent);
      color: inherit;
    }
    .actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .count {
      font-size: var(--text-xs);
      color: var(--color-muted);
      font-variant-numeric: tabular-nums;
    }
    .error {
      font-size: var(--text-sm);
      color: var(--color-danger, inherit);
    }
  `,
})
export class AnalysisPanel {
  protected readonly hub = inject(HubViewState);
  protected readonly analysis = inject(AnalysisState);
  private readonly session = inject(DiscussionService).session;

  /** No recording is picked yet: the page opens its recordings to pick from. */
  readonly pickRecording = output<void>();

  protected readonly question = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  /** The session is on its way into the task (it does not run yet). */
  protected readonly entering = computed(
    () => (this.hub.running() !== 'analysis' || this.hub.syncing()) && !this.analysis.waiting(),
  );
  /** What the task said when it asked for the first question (its script), else a hint. */
  protected readonly intro = computed(() => {
    const pending = this.session.pendingQuestion();
    const own = this.hub.ask() && !pending?.schema?.properties?.[HUB_CHOICE_FIELD] ? pending?.question?.trim() : '';
    return own || INTRO;
  });

  protected canSend(): boolean {
    return this.analysis.canAsk() && !!this.question.value.trim();
  }

  /** Enter sends, Shift+Enter breaks the line. */
  protected onEnter(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.send();
  }

  protected async send(): Promise<void> {
    if (!this.canSend()) return;
    const text = this.question.value;
    this.question.setValue('');
    if (!(await this.analysis.ask(text))) this.question.setValue(text);
  }
}
