import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Says that something is on its way (a hub switch, a pick, a recording loading), with a small
 * turning mark, where the page is being rebuilt. `floating`: a pill over stale content.
 */
@Component({
  selector: 'app-busy-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', 'aria-live': 'polite', '[class.floating]': 'floating()' },
  template: `<span class="mark" aria-hidden="true"></span> {{ label() }}`,
  styles: `
    :host {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      color: var(--color-muted);
    }
    :host(.floating) {
      position: sticky;
      top: 0;
      z-index: 5;
      align-self: center;
      padding: var(--space-2) var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: var(--elevation-2, none);
    }
    .mark {
      flex: none;
      width: 1em;
      height: 1em;
      border: 2px solid var(--color-border);
      border-top-color: var(--color-accent);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .mark {
        animation-duration: 2.4s;
      }
    }
  `,
})
export class BusyLine {
  readonly label = input('Einen Moment …');
  readonly floating = input(false);
}
