import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LoadingMark } from '../player/loading-mark';

/**
 * Says that something is on its way (the session starting, a hub switch, a pick, a recording
 * loading) with the brand's busy mark, where the page is being rebuilt: the mark large with the
 * label below it, centred. `floating`: a small pill centred over stale content.
 */
@Component({
  selector: 'app-busy-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadingMark],
  host: { role: 'status', 'aria-live': 'polite', '[class.floating]': 'floating()' },
  template: `<app-loading-mark aria-hidden="true" /><span class="label">{{ label() }}</span>`,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      align-items: center;
      justify-self: center;
      align-self: center;
      padding-block: var(--space-6);
      color: var(--color-muted);
      text-align: center;
    }
    app-loading-mark {
      width: 4rem;
    }
    /* Centred in the content area (the nearest positioned ancestor, the stage), over what is there. */
    :host(.floating) {
      position: absolute;
      inset: 0;
      z-index: 5;
      width: fit-content;
      height: fit-content;
      margin: auto;
      flex-direction: row;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-4) var(--space-2) var(--space-3);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: var(--elevation-2, none);
    }
    :host(.floating) app-loading-mark {
      width: 1.75rem;
    }
  `,
})
export class BusyLine {
  readonly label = input('Einen Moment …');
  readonly floating = input(false);
}
