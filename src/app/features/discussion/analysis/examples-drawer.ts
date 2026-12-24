import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DsButton, DsIcon } from '@leanscope/app-kit-angular/design-system';
import { ExampleCards } from './example-cards';

/** "Beispielfragen": the example questions again, above the field, once the welcome screen is gone. */
@Component({
  selector: 'app-examples-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsButton, DsIcon, ExampleCards],
  template: `
    <header class="head">
      <h2><ds-icon name="spark" /> Beispielfragen</h2>
      <button ds-button variant="ghost" size="icon" type="button" aria-label="Schließen" (click)="closed.emit()"><ds-icon name="close" /></button>
    </header>
    <app-example-cards [examples]="examples()" [enabled]="enabled()" (pick)="pick.emit($event)" />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      max-height: 22rem;
      overflow: auto;
      padding: var(--space-4) var(--space-5) var(--space-5);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface);
      box-shadow: var(--elevation-2);
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      margin: 0;
      font-size: var(--text-sm);
    }
    h2 ds-icon {
      color: var(--color-accent);
    }
  `,
})
export class ExamplesDrawer {
  readonly examples = input.required<readonly string[]>();
  readonly enabled = input(true);
  readonly pick = output<string>();
  readonly closed = output<void>();
}
