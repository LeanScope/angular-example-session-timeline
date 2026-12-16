import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { DsButton, DsIcon } from '../../../design-system';
import { STEP_COMMENT_TEXT_MAX } from '../../../leanscope/agent-server.types';
import { CommentService } from '../state/comment.service';

/** Room the popover keeps from the viewport's edges (px). */
const EDGE = 8;
/** The popover's width (px), also used to keep it inside the viewport. */
const WIDTH = 320;

/**
 * The comments of one phrase, under its comment button on the timeline: the list (oldest
 * first, each with a delete button), a text field (1–4000 characters) and "Kommentieren".
 * Reads and writes through `CommentService`; its errors show here, never swallowed.
 */
@Component({
  selector: 'app-comment-popover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DsButton, DsIcon],
  host: {
    role: 'dialog',
    'aria-modal': 'false',
    '[attr.aria-label]': '"Kommentare zu " + speaker()',
    '[style.top.px]': 'position().top',
    '[style.left.px]': 'position().left',
    '(document:keydown.escape)': 'closed.emit()',
    '(document:pointerdown)': 'outside($event)',
  },
  template: `
    <header>
      <div class="phrase">
        <strong>{{ speaker() }}</strong>
        <span>{{ phrase() }}</span>
      </div>
      <button ds-button variant="ghost" size="icon" type="button" aria-label="Schließen" (click)="closed.emit()">
        <ds-icon name="close" />
      </button>
    </header>

    @let current = thread();
    @if (current.loading && !current.comments) {
      <p class="muted">Kommentare werden geladen …</p>
    } @else if (current.comments) {
      <ul>
        @for (comment of current.comments; track comment.guid) {
          <li>
            <p>{{ comment.text }}</p>
            <div class="meta">
              @if (comment.createdAt) {
                <time [attr.datetime]="comment.createdAt">{{ when(comment.createdAt) }}</time>
              }
              <button
                ds-button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Kommentar löschen"
                title="Kommentar löschen"
                [disabled]="current.saving"
                (click)="remove(comment.guid)"
              >
                <ds-icon name="close" />
              </button>
            </div>
          </li>
        } @empty {
          <li class="muted">Noch keine Kommentare.</li>
        }
      </ul>
    }

    @if (current.error) {
      <p class="error" role="alert">
        {{ current.error }}
        @if (!current.comments) {
          <button ds-button variant="ghost" size="sm" type="button" (click)="reload()">Erneut versuchen</button>
        }
      </p>
    }

    <form (submit)="$event.preventDefault(); submit()">
      <textarea
        #field
        rows="3"
        aria-label="Kommentar"
        placeholder="Was fällt dir an dieser Phrase auf?"
        [formControl]="text"
        [attr.maxlength]="max"
        (keydown.meta.enter)="submit()"
        (keydown.control.enter)="submit()"
      ></textarea>
      <div class="actions">
        <span class="muted count">{{ length() }} / {{ max }}</span>
        <button ds-button size="sm" type="submit" [disabled]="text.invalid || current.saving">
          {{ current.saving ? 'Wird gespeichert …' : 'Kommentieren' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 40;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      box-sizing: border-box;
      width: ${WIDTH}px;
      max-height: min(28rem, calc(100vh - ${EDGE * 2}px));
      padding: var(--space-3);
      overflow: auto;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: 0 0.5rem 1.5rem color-mix(in srgb, var(--color-text) 16%, transparent);
      font-size: var(--text-sm);
    }
    header {
      display: flex;
      gap: var(--space-2);
      align-items: flex-start;
    }
    .phrase {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }
    .phrase span {
      display: -webkit-box;
      overflow: hidden;
      color: var(--color-muted);
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
    }
    ul {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li:not(.muted) {
      padding: var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--color-surface-sunken);
    }
    li p {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: var(--color-muted);
      font-size: var(--text-xs);
    }
    .meta button {
      margin-left: auto;
    }
    .muted {
      margin: 0;
      color: var(--color-muted);
    }
    .error {
      margin: 0;
      color: var(--color-danger);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      padding: var(--space-2);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      resize: vertical;
    }
    .actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .count {
      font-size: var(--text-xs);
    }
  `,
})
export class CommentPopover {
  /** The commented phrase (the step's guid). */
  readonly stepGuid = input.required<string>();
  readonly speaker = input('');
  readonly phrase = input('');
  /** The comment button it opens under (viewport px). */
  readonly anchor = input.required<{ top: number; bottom: number; left: number }>();
  readonly closed = output<void>();

  protected readonly max = STEP_COMMENT_TEXT_MAX;
  protected readonly comments = inject(CommentService);
  protected readonly thread = computed(() => this.comments.thread(this.stepGuid()));
  protected readonly text = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(STEP_COMMENT_TEXT_MAX)],
  });
  private readonly typed = toSignal(this.text.valueChanges, { initialValue: this.text.value });
  protected readonly length = computed(() => this.typed().length);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');

  /** Under the button, kept inside the viewport (above it when there is no room below). */
  protected readonly position = computed(() => {
    const { top, bottom, left } = this.anchor();
    const room = typeof window === 'undefined' ? { w: 1280, h: 800 } : { w: window.innerWidth, h: window.innerHeight };
    const x = Math.min(Math.max(EDGE, left), room.w - WIDTH - EDGE);
    const below = room.h - bottom > 320;
    return { left: x, top: below ? bottom + 4 : Math.max(EDGE, top - 4 - Math.min(448, room.h - EDGE * 2)) };
  });

  constructor() {
    afterNextRender(() => this.field()?.nativeElement.focus());
  }

  protected async submit(): Promise<void> {
    if (this.text.invalid || this.thread().saving) return;
    if (await this.comments.add(this.stepGuid(), this.text.value)) this.text.reset();
  }

  protected remove(commentGuid: string): void {
    void this.comments.remove(this.stepGuid(), commentGuid);
  }

  protected reload(): void {
    void this.comments.load(this.stepGuid(), true);
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.valueOf())
      ? iso
      : date.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** A press outside closes it; the comment buttons open their own one (handled on the timeline). */
  protected outside(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (!target || this.host.nativeElement.contains(target) || target.closest?.('[data-clip-comment]')) return;
    this.closed.emit();
  }
}
