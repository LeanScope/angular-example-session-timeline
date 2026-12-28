import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DsButton } from '@leanscope/app-kit-angular/design-system';
import { BrandService } from '@leanscope/app-kit-angular/design-system';
import type { AppSummary } from '@leanscope/app-kit-angular';
import { AppsError, LeanScopeAppsService } from '@leanscope/app-kit-angular';
import { LeanScopeAuthService } from '@leanscope/app-kit-angular';
import { LeanScopeLaunch } from '@leanscope/app-kit-angular';
import { appAddressParams, supportModeOf } from '@leanscope/app-kit-angular';

/** The app resources of one repository. */
interface RepositoryGroup {
  repositoryId: number;
  name: string;
  apps: AppSummary[];
}

/**
 * The start page of a deployed app opened directly, after login: one tile per app resource
 * (Custom Agentic Session App), in every repository the user reaches. A tile opens the app's
 * address (`/?repo=<repositoryId>&app=<_guid>`), which launches that app's session.
 *
 * LeanScope classic shows the same tiles on its home screen and opens the app itself.
 */
@Component({
  selector: 'app-launch-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsButton, RouterLink],
  template: `
    <header>
      @if (brand().wordmark; as wordmark) {
        <img class="logo" [src]="wordmark" [alt]="brand().name" />
      } @else {
        <img class="logo" [src]="brand().logo" [alt]="brand().name" />
      }
      <span class="account">
        {{ auth.email() }}
        <button ds-button variant="ghost" type="button" (click)="signOut()">Abmelden</button>
      </span>
    </header>

    <h1>Was möchten Sie öffnen?</h1>

    @if (error(); as message) {
      <p class="error" role="alert">{{ message }}</p>
    } @else if (groups() === null) {
      <p class="hint" aria-live="polite">Ihre Repositories werden gelesen …</p>
    } @else if (groups()!.length === 0) {
      <p class="hint">
        In keinem Ihrer Repositories ist eine App eingerichtet. Legen Sie in LeanScope eine Ressource
        vom Typ „Custom Agentic Session App“ an.
      </p>
    } @else {
      @for (group of groups(); track group.repositoryId) {
        <section [attr.aria-label]="group.name">
          @if (groups()!.length > 1) {
            <h2>{{ group.name }}</h2>
          }
          <ul>
            @for (app of group.apps; track app._guid) {
              <li>
                <button type="button" class="tile" (click)="open(app)">
                  @if (app.imageUrl) {
                    <img [src]="app.imageUrl" alt="" />
                  }
                  <span class="title">{{ app.title }}</span>
                  @if (app.description) {
                    <span class="description">{{ app.description }}</span>
                  }
                </button>
              </li>
            }
          </ul>
        </section>
      }
    }

    <p class="connect"><a routerLink="/" [queryParams]="{ variant: 'token' }">Mit laufender Session verbinden</a></p>
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      gap: var(--space-4);
      max-width: 64rem;
      min-height: 100dvh;
      margin: 0 auto;
      padding: var(--space-6) var(--space-4);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .logo {
      width: auto;
      height: 2rem;
    }
    .account {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    h1 {
      margin: var(--space-4) 0 0;
      font-size: var(--text-lg);
    }
    h2 {
      margin: var(--space-2) 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tile {
      display: grid;
      align-content: start;
      gap: var(--space-2);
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
      box-shadow: var(--elevation-1);
    }
    .tile:hover,
    .tile:focus-visible {
      box-shadow: var(--elevation-2);
    }
    .tile img {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      border-radius: var(--radius-sm);
    }
    .title {
      font-weight: 600;
    }
    .description {
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .connect {
      margin: 0;
      font-size: var(--text-sm);
    }
    .connect a {
      color: var(--color-text);
    }
    .hint {
      margin: 0;
      color: var(--color-muted);
    }
    .error {
      margin: 0;
      color: var(--color-danger);
    }
  `,
})
export class LaunchPage implements OnInit {
  protected readonly auth = inject(LeanScopeAuthService);
  protected readonly brand = inject(BrandService).brand;
  private readonly apps = inject(LeanScopeAppsService);
  private readonly launch = inject(LeanScopeLaunch);
  private readonly router = inject(Router);

  private readonly list = signal<AppSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The tiles by repository; `null` while they are read. */
  protected readonly groups = computed<RepositoryGroup[] | null>(() => {
    const apps = this.list();
    if (apps === null) return null;
    const groups = new Map<number, RepositoryGroup>();
    for (const app of apps) {
      const group = groups.get(app.repositoryId) ?? {
        repositoryId: app.repositoryId,
        name: app.repositoryName?.trim() || `Repository ${app.repositoryId}`,
        apps: [],
      };
      group.apps.push(app);
      groups.set(app.repositoryId, group);
    }
    return [...groups.values()];
  });

  ngOnInit(): void {
    // A session LeanScope opened earlier in this tab is not the one picked here.
    this.launch.forget();
    void this.load();
  }

  protected open(app: AppSummary): void {
    // The list keeps the support mode it was opened with (`/apps?supportMode=…`).
    const supportMode = supportModeOf(window.location.search);
    void this.router.navigate(['/'], {
      queryParams: appAddressParams({ repositoryId: app.repositoryId, app: app._guid, supportMode }),
    });
  }

  protected signOut(): void {
    this.auth.signOut();
    void this.router.navigate(['/login']);
  }

  private async load(): Promise<void> {
    try {
      const apps = await this.apps.list();
      // With exactly one app there is nothing to pick.
      if (apps.length === 1) return this.open(apps[0]);
      this.list.set(apps);
    } catch (err) {
      this.error.set(
        err instanceof AppsError && err.status === 404
          ? 'Dieser Agent-Server kennt noch keine Apps (GET /api/v1/apps fehlt).'
          : `Die Apps konnten nicht gelesen werden. ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
