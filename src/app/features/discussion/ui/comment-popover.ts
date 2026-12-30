import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { DsButton, DsConfirmButton, DsIcon } from '@leanscope/app-kit-angular/design-system';
import { STEP_COMMENT_TEXT_MAX } from '@leanscope/app-kit-angular';
import { UserAvatar } from '@leanscope/app-kit-angular/ui';
import { BrokenImages } from '../shared/broken-images';
import { CommentService } from '../state/comment.service';

/** Room the popover keeps from the viewport's edges (px). */
const EDGE = 8;
/** The popover's width (px), also used to keep it inside the viewport. */
const WIDTH = 320;
/** Between the anchor and the popover (px): room for the caret. */
const GAP = 10;
/** Below the anchor needs this much room (px), else it opens above when there is more room there. */
const PREFERRED_HEIGHT = 360;
/** At most this tall (px, 28rem). */
const MAX_HEIGHT = 448;
/** Where the caret sits from the popover's left edge when the anchor allows (px). */
const CARET_INSET = 24;

/**
 * The comments of one phrase, under its pill in the timeline's comments row: the list (oldest
 * first, each with its author's picture, which writes them an e-mail, and a delete button that asks
 * first), a text field (1–4000 characters) and "Kommentieren".
 * Reads and writes through `CommentService`; its errors show here, never swallowed.
 */
@Component({
  selector: 'app-comment-popover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DsButton, DsConfirmButton, DsIcon, UserAvatar],
  host: {
    role: 'dialog',
    'aria-modal': 'false',
    '[attr.aria-label]': '"Kommentare zu " + speaker()',
    '[style.top.px]': 'position().top',
    '[style.bottom.px]': 'position().bottom',
    '[style.left.px]': 'position().left',
    '[style.--caret-x.px]': 'position().caret',
    '[attr.data-side]': 'position().side',
    '(document:keydown.escape)': 'closed.emit()',
    '(document:pointerdown)': 'outside($event)',
  },
  template: `
    <div class="body" [style.max-height.px]="position().maxHeight">
    <header>
      <div class="phrase">
        <div class="speaker">
          @if (images.usable(image()); as src) {
            <img class="portrait" [src]="src" alt="" (error)="images.markBroken(src)" />
          } @else if (initials()) {
            <span class="portrait" aria-hidden="true">{{ initials() }}</span>
          }
          <strong>{{ speaker() }}</strong>
        </div>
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
              @if (comment.userEmail; as email) {
                <a class="author" [href]="mailto(email)" [title]="email" [attr.aria-label]="'E-Mail an ' + email">
                  <ls-user-avatar [email]="email" />
                </a>
              }
              @if (comment.createdAt) {
                <time [attr.datetime]="comment.createdAt">{{ when(comment.createdAt) }}</time>
              }
              <ds-confirm-button
                label="Kommentar löschen"
                [disabled]="current.saving"
                (confirmed)="remove(comment.guid)"
              />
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
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 40;
      box-sizing: border-box;
      width: ${WIDTH}px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: 0 0.5rem 1.5rem color-mix(in srgb, var(--color-text) 16%, transparent);
      font-size: var(--text-sm);
    }
    /* The caret points at the commented phrase's start: a rotated square on the edge facing it. */
    :host::before {
      content: '';
      position: absolute;
      left: calc(var(--caret-x, ${CARET_INSET}px) - 6px);
      width: 10px;
      height: 10px;
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      transform: rotate(45deg);
    }
    :host([data-side='above'])::before {
      bottom: -6px;
      border-top-color: transparent;
      border-left-color: transparent;
    }
    :host([data-side='below'])::before {
      top: -6px;
      border-right-color: transparent;
      border-bottom-color: transparent;
    }
    .body {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      box-sizing: border-box;
      padding: var(--space-3);
      overflow: auto;
      border-radius: inherit;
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
    .speaker {
      display: flex;
      gap: var(--space-2);
      align-items: center;
    }
    .speaker strong {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    /* Taller than the line it stands in; the negative margin keeps the line's height. */
    .portrait {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 1.75rem;
      height: 1.75rem;
      margin-block: -0.25rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-pill);
      background: var(--color-surface);
      font-size: 0.625rem;
      font-weight: 700;
      object-fit: cover;
    }
    .phrase > span {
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
      gap: var(--space-2);
      color: var(--color-muted);
      font-size: var(--text-xs);
    }
    .author {
      --avatar-size: 1.5rem;
      display: inline-flex;
      border-radius: var(--radius-pill);
      text-decoration: none;
    }
    .author:hover ls-user-avatar {
      border-color: var(--color-accent);
    }
    .meta ds-confirm-button {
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
  /** The speaker's portrait, or else (none, or it does not load) their initials. */
  readonly image = input<string | null>(null);
  readonly initials = input('');
  readonly phrase = input('');
  /** The pill (or the line in the comments row) it opens under (viewport px). */
  readonly anchor = input.required<{ top: number; bottom: number; left: number }>();
  readonly closed = output<void>();

  protected readonly max = STEP_COMMENT_TEXT_MAX;
  protected readonly images = inject(BrokenImages);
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

  /**
   * Right at the anchor, with the caret on its x: below it when there is room, else above it
   * where there is more room. Above, it is anchored by its bottom edge, so it grows upwards
   * from the anchor whatever its height. Kept inside the viewport; the body scrolls beyond.
   */
  protected readonly position = computed(() => {
    const { top, bottom, left } = this.anchor();
    const room = typeof window === 'undefined' ? { w: 1280, h: 800 } : { w: window.innerWidth, h: window.innerHeight };
    const x = Math.min(Math.max(EDGE, left - CARET_INSET), room.w - WIDTH - EDGE);
    const caret = Math.min(Math.max(14, left - x), WIDTH - 14);
    const roomBelow = room.h - bottom - GAP - EDGE;
    const roomAbove = top - GAP - EDGE;
    const below = roomBelow >= PREFERRED_HEIGHT || roomBelow >= roomAbove;
    const maxHeight = Math.max(160, Math.min(MAX_HEIGHT, below ? roomBelow : roomAbove));
    return below
      ? { side: 'below', left: x, caret, top: bottom + GAP, bottom: null, maxHeight }
      : { side: 'above', left: x, caret, top: null, bottom: room.h - top + GAP, maxHeight };
  });

  constructor() {
    afterNextRender(() => this.field()?.nativeElement.focus());
    // Another phrase picked in the comments row: a fresh field, ready to type (a draft never
    // lands on a phrase it was not written for).
    let shown: string | null = null;
    effect(() => {
      const step = this.stepGuid();
      if (shown !== null && shown !== step) {
        untracked(() => this.text.reset());
        queueMicrotask(() => this.field()?.nativeElement.focus());
      }
      shown = step;
    });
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

  /** A new e-mail to `email`; encoded, so an address can never add a subject or a recipient. */
  protected mailto(email: string): string {
    return `mailto:${email.split('@').map(encodeURIComponent).join('@')}`;
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.valueOf())
      ? iso
      : date.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  }

  /**
   * A press outside closes it. The comments row is not outside: its pills and clicks open the
   * phrase they name in this popover (handled on the timeline).
   */
  protected outside(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (!target || this.host.nativeElement.contains(target) || target.closest?.('[data-clip-comment], .track-comments')) return;
    this.closed.emit();
  }
}
