import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LEANSCOPE_CONFIG, missingConfig, missingSessionConfig } from '@leanscope/app-kit-angular';

/**
 * Setup page: shows whether the app is configured. With a choreo of its own in `.env` (local
 * development) it also starts a session of it.
 */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h1>Your LeanScope MVP starts here</h1>
    <p>
      This app runs a LeanScope choreo through the Agent Server and shows the conversation. Ask your
      coding agent to build your MVP screens around it.
    </p>

    @if (ownChoreo) {
      <p>
        Choreo: <code>{{ config.choreoScenarioGuid }}</code>
      </p>
      <a class="button" routerLink="/session">Start session</a>
    } @else if (missing.length === 0) {
      <p>
        The setup is complete. Open the app from LeanScope, or
        <a routerLink="/" [queryParams]="{ variant: 'token' }">join a running session</a>.
      </p>
    } @else {
      <section class="setup" aria-labelledby="setup-title">
        <h2 id="setup-title">Finish the setup</h2>
        <p>Still missing:</p>
        <ul>
          @for (item of missing; track item) {
            <li>{{ item }}</li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .setup {
      padding: 1rem;
      border-radius: 0.75rem;
      background: var(--ls-surface);
    }
    .setup h2 {
      margin-top: 0;
    }
  `,
})
export class HomePage {
  protected readonly config = inject(LEANSCOPE_CONFIG);
  protected readonly missing = missingConfig(this.config);
  /** Whether `.env` names a choreo and its repository. */
  protected readonly ownChoreo = missingSessionConfig(this.config).length === 0;
}
