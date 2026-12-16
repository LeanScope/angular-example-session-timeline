import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { HubChoice, HubOption } from '../model/hub-choice';

/**
 * The hub's question "Was möchtest du tun?" as one button per task, exactly as the session
 * offers them right now (`HubChoice`, from the step's schema). An option the server marks
 * `disabled` (e.g. play and comment before a recording is picked) is greyed out and cannot be
 * clicked; its description says why it is offered at all.
 */
@Component({
  selector: 'app-hub-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hub" aria-labelledby="hub-prompt">
      <h2 id="hub-prompt">{{ choice().prompt }}</h2>
      <ul>
        @for (option of choice().options; track option.value) {
          <li>
            <button
              type="button"
              class="option"
              [disabled]="option.disabled || !!submitting()"
              [attr.aria-disabled]="option.disabled ? 'true' : null"
              [attr.aria-busy]="submitting() === option.value ? 'true' : null"
              [class.inert]="option.disabled"
              [title]="option.disabled ? 'Noch nicht möglich' : ''"
              (click)="pick(option)"
            >
              <span class="title">{{ option.title }}</span>
              @if (option.description) {
                <span class="description">{{ option.description }}</span>
              }
            </button>
          </li>
        }
      </ul>
      @if (error(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
    </section>
  `,
  styles: `
    .hub {
      display: grid;
      gap: var(--space-3);
    }
    h2 {
      margin: 0;
      font-size: var(--text-md, 1rem);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .option {
      display: grid;
      gap: var(--space-1);
      width: 100%;
      height: 100%;
      padding: var(--space-3) var(--space-4);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      transition: border-color var(--motion-fast) var(--ease-standard);
    }
    .option:hover:not(:disabled) {
      border-color: var(--color-accent);
    }
    .option:disabled {
      cursor: default;
    }
    .option.inert {
      opacity: 0.5;
      background: var(--color-surface-sunken);
    }
    .option[aria-busy='true'] {
      border-color: var(--color-accent);
    }
    .title {
      font-weight: 600;
    }
    .description {
      font-size: var(--text-sm);
      color: var(--color-text-muted, inherit);
    }
    .error {
      margin: 0;
      font-size: var(--text-sm);
      color: var(--color-danger, inherit);
    }
  `,
})
export class HubSwitcher {
  readonly choice = input.required<HubChoice>();
  /** The option being submitted (its value); all options wait meanwhile. */
  readonly submitting = input<string | null>(null);
  readonly error = input<string | null>(null);
  readonly picked = output<HubOption>();

  protected pick(option: HubOption): void {
    // A disabled button gets no click; this is the second line of defence.
    if (option.disabled || this.submitting()) return;
    this.picked.emit(option);
  }
}
