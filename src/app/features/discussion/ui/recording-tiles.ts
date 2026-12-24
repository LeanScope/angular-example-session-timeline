import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DsButton, DsSkeleton } from '@leanscope/app-kit-angular/design-system';
import { formatStart } from '../model/released-recordings';
import type { RecordingEntry } from '../model/repository-recording';

/**
 * The released recordings as tiles to pick one: what the hub's browse task asks for, in the
 * middle of the page. Each tile shows the title and when the recording started (local time);
 * the session's current pick is marked. `null` recordings: still being read.
 */
@Component({
  selector: 'app-recording-tiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsButton, DsSkeleton],
  template: `
    <section class="tiles" aria-labelledby="recording-tiles-prompt">
      <h2 id="recording-tiles-prompt">{{ prompt() }}</h2>
      @if (error(); as message) {
        <p class="note" role="alert">{{ message }}</p>
        <button ds-button variant="secondary" type="button" (click)="retry.emit()">Erneut versuchen</button>
      } @else if (recordings(); as list) {
        @if (list.length) {
          <ul>
            @for (recording of list; track recording.guid) {
              <li>
                <button
                  type="button"
                  class="tile"
                  [class.current]="recording.guid === current()"
                  [attr.aria-current]="recording.guid === current() ? 'true' : null"
                  [attr.aria-busy]="busy() === recording.guid ? 'true' : null"
                  [disabled]="disabled() || !!busy()"
                  (click)="picked.emit(recording.guid)"
                >
                  <span class="title">{{ recording.title }}</span>
                  @if (recording.start) {
                    <time class="start" [attr.datetime]="recording.start">{{ started(recording.start) }}</time>
                  }
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="note">Es wurden noch keine Aufzeichnungen freigegeben.</p>
        }
      } @else {
        <div class="loading" aria-busy="true" aria-label="Aufzeichnungen werden geladen">
          <ds-skeleton /> <ds-skeleton /> <ds-skeleton />
        </div>
      }
    </section>
  `,
  styles: `
    .tiles {
      display: grid;
      justify-items: start;
      gap: var(--space-4);
    }
    .tiles > ul,
    .tiles > .loading {
      justify-self: stretch;
    }
    h2 {
      margin: 0;
      font-size: var(--text-lg, 1.25rem);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tile {
      display: grid;
      gap: var(--space-1);
      width: 100%;
      height: 100%;
      padding: var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      transition: border-color var(--motion-fast) var(--ease-standard);
    }
    .tile:hover:not(:disabled),
    .tile.current,
    .tile[aria-busy='true'] {
      border-color: var(--color-accent);
    }
    .tile:disabled {
      cursor: default;
    }
    .tile:disabled:not([aria-busy='true']) {
      opacity: 0.6;
    }
    .title {
      font-weight: 600;
    }
    .start {
      font-size: var(--text-sm);
      color: var(--color-muted);
    }
    .note {
      margin: 0;
      color: var(--color-muted);
    }
    .loading {
      display: grid;
      gap: var(--space-2);
    }
  `,
})
export class RecordingTiles {
  readonly recordings = input<RecordingEntry[] | null>(null);
  readonly error = input<string | null>(null);
  readonly prompt = input('Welche Aufzeichnung möchtest du sichten?');
  /** The guid of the session's current pick. */
  readonly current = input<string | null>(null);
  /** The guid being submitted; every tile waits meanwhile. */
  readonly busy = input<string | null>(null);
  /** Nothing asks for a recording yet (the task is on its way). */
  readonly disabled = input(false);
  readonly picked = output<string>();
  /** The list could not be read: read it again. */
  readonly retry = output<void>();

  protected readonly started = formatStart;
}
