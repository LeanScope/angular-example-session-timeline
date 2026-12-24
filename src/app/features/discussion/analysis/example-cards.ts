import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DsIcon } from '@leanscope/app-kit-angular/design-system';

/** Example questions as cards; a click puts the question into the field. On the welcome screen and in the drawer. */
@Component({
  selector: 'app-example-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsIcon],
  template: `
    @for (text of examples(); track text) {
      <button type="button" class="card" [disabled]="!enabled()" (click)="pick.emit(text)">
        <ds-icon name="message" /> <span>{{ text }}</span>
      </button>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
      gap: var(--space-3);
    }
    .card {
      display: flex;
      gap: var(--space-3);
      align-items: flex-start;
      padding: var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: var(--text-sm);
      text-align: left;
      cursor: pointer;
      transition:
        transform var(--motion-fast) var(--ease-standard),
        box-shadow var(--motion-fast) var(--ease-standard),
        border-color var(--motion-fast) var(--ease-standard);
    }
    .card ds-icon {
      flex: none;
      color: var(--color-accent);
    }
    .card:hover:not(:disabled) {
      border-color: var(--color-accent);
      box-shadow: var(--elevation-2);
      transform: translateY(-2px);
    }
    .card:disabled {
      cursor: default;
      opacity: 0.6;
    }
    @media (prefers-reduced-motion: reduce) {
      .card {
        transition: none;
      }
    }
  `,
})
export class ExampleCards {
  readonly examples = input.required<readonly string[]>();
  readonly enabled = input(true);
  readonly pick = output<string>();
}
