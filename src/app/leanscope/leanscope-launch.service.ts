import { Injectable, computed, inject, signal } from '@angular/core';
import type { SessionConfig } from './agent-server.types';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';

const STORAGE_KEY = 'leanscope.launch';

/** The session token LeanScope opened the app with, and the path it came with. */
interface StoredLaunch {
  sessionToken: string;
  path: string;
}

/** An app resource (a Custom Agentic Session App) the app runs for. */
export interface LaunchedApp {
  /** The app resource's `_guid`. */
  _guid: string;
  /** Its app name (e.g. `group-discussion`), once the session told it. */
  name?: string;
}

/**
 * How this app was opened, and therefore which repository, choreo and session it works with.
 *
 * Three ways in:
 * - **From LeanScope** (classic, or the agent server's `run-choreo` plugin): the URL carries
 *   `?sessionToken=…` of a session LeanScope already started. `capture()` takes the token out of
 *   the address bar (it stays in this tab's sessionStorage, so a reload still works) and reads
 *   `GET …/config` for the session's repository, choreo and app. No login is needed: the token
 *   authorizes the session's routes.
 * - **An app picked after login** (`/<repositoryId>/<appGuid>`): `select()` names the app
 *   resource. Starting the session then goes through `POST /api/v1/apps/<guid>/launch`.
 * - **Neither**: the build-time LEANSCOPE_REPOSITORY_ID and LEANSCOPE_CHOREO_SCENARIO_GUID, as
 *   before (local development).
 *
 * `mode` says which credential starts sessions: the login when the user is signed in, else the
 * session token.
 *
 * **Reads are session-scoped.** An app reads its repository only through a session's routes
 * (`RepositoryResourcesService`): the launched session's, or, signed in, the entry choreo's session
 * the app created itself and handed over with `adopt()`. `sessionUrl` is that session, and
 * `session()` waits for it.
 */
@Injectable({ providedIn: 'root' })
export class LeanScopeLaunch {
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly fetch = inject(LEANSCOPE_FETCH);
  private readonly auth = inject(LeanScopeAuthService);

  private readonly _sessionToken = signal<string | null>(null);
  private readonly _repositoryId = signal<string | null>(null);
  private readonly _choreoScenarioGuid = signal<string | null>(null);
  private readonly _app = signal<LaunchedApp | null>(null);
  /** `controllerUrl` of the entry session the app created itself (signed in), see `adopt()`. */
  private readonly _adopted = signal<string | null>(null);
  /** Waiting for `session()`: settled by `adopt()`. */
  private waiting: { resolve: (url: string) => void; reject: (err: Error) => void }[] = [];
  private configRead: Promise<void> = Promise.resolve();

  /** The session LeanScope opened the app for, if it did. */
  readonly sessionToken = this._sessionToken.asReadonly();
  /** The app resource this app runs for, if one was launched or picked. */
  readonly app = this._app.asReadonly();
  /** The repository to read: the launched session's, the picked app's, else LEANSCOPE_REPOSITORY_ID. */
  readonly repositoryId = computed(
    () => this._repositoryId() || this.config.repositoryId?.trim() || '',
  );
  /** The entry choreo: the launched session's, else LEANSCOPE_CHOREO_SCENARIO_GUID. */
  readonly choreoScenarioGuid = computed(
    () => this._choreoScenarioGuid() || this.config.choreoScenarioGuid?.trim() || '',
  );
  /** `…/api/v1/sessions/<token>` of the launched session, if there is one. */
  readonly controllerUrl = computed(() => {
    const token = this._sessionToken();
    const server = this.config.agentServerUrl.trim().replace(/\/+$/, '');
    return token && server ? `${server}/api/v1/sessions/${encodeURIComponent(token)}` : null;
  });
  /**
   * The session the app reads through: the launched one, else the entry session it created itself
   * and adopted. `null` until there is one.
   */
  readonly sessionUrl = computed(() => this.controllerUrl() ?? this._adopted());
  /** Which credential starts sessions: the login, the launched session's token, or none. */
  readonly mode = computed<'login' | 'session' | 'none'>(() =>
    this.auth.signedIn() ? 'login' : this._sessionToken() ? 'session' : 'none',
  );

  /**
   * Run once before the first navigation (see app.config.ts). Takes `?sessionToken=` out of the
   * address bar, so it is not bookmarked, shared or kept in the history, and starts reading the
   * session's config. Resolves when that is read (or failed); the app need not wait for it.
   */
  capture(
    location: Pick<Location, 'href'> = window.location,
    history: Pick<History, 'replaceState' | 'state'> = window.history,
  ): Promise<void> {
    const url = new URL(location.href);
    const token = url.searchParams.get('sessionToken')?.trim();
    if (token) {
      url.searchParams.delete('sessionToken');
      history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
      writeStored({ sessionToken: token, path: url.pathname });
      this._sessionToken.set(token);
    } else {
      // A reload of the same page keeps its session; another page of the app does not.
      const stored = readStored();
      if (stored && samePage(stored.path, url.pathname)) this._sessionToken.set(stored.sessionToken);
    }
    this.configRead = this._sessionToken() ? this.readConfig() : Promise.resolve();
    return this.configRead;
  }

  /** Resolves once the launched session's config is read (or could not be). */
  ready(): Promise<void> {
    return this.configRead;
  }

  /**
   * Hands over the entry choreo's session the app created itself (signed in, no session launched):
   * reads go through it from now on. `null` with an `error` says that none is coming, so whoever
   * waits in `session()` hears why; `null` alone forgets it.
   */
  adopt(controllerUrl: string | null, error?: string): void {
    const url = controllerUrl?.trim() || null;
    this._adopted.set(url);
    if (url) this.settle((w) => w.resolve(url));
    else if (error) this.settle((w) => w.reject(new Error(error)));
  }

  /**
   * Resolves with the `controllerUrl` of the session to read through (`sessionUrl`). Waits while
   * one is coming (signed in, with an entry choreo or a picked app: the app creates it); rejects
   * at once when none can come.
   */
  async session(): Promise<string> {
    await this.configRead;
    const url = this.sessionUrl();
    if (url) return url;
    if (!this.auth.signedIn()) throw new Error('No session to read through: sign in to LeanScope, or open the app from LeanScope.');
    if (!this._app() && !this.choreoScenarioGuid()) throw new Error('No session to read through: no app is picked and no entry choreo is configured.');
    return new Promise<string>((resolve, reject) => this.waiting.push({ resolve, reject }));
  }

  private settle(how: (w: { resolve: (url: string) => void; reject: (err: Error) => void }) => void): void {
    const waiting = this.waiting;
    this.waiting = [];
    waiting.forEach(how);
  }

  /** The app resource picked after login (`/<repositoryId>/<appGuid>`). */
  select(repositoryId: string, appGuid: string): void {
    const repository = repositoryId.trim();
    const guid = appGuid.trim();
    if (!repository || !guid) return;
    this._repositoryId.set(repository);
    if (this._app()?._guid !== guid) this._app.set({ _guid: guid });
  }

  /** No picked app any more; a session LeanScope opened the app for stays. */
  deselect(): void {
    if (this._sessionToken()) return;
    this._repositoryId.set(null);
    this._app.set(null);
  }

  /** Back to the start: no launched session and no picked app any more. */
  forget(): void {
    clearStored();
    this._sessionToken.set(null);
    this._repositoryId.set(null);
    this._choreoScenarioGuid.set(null);
    this._app.set(null);
    this._adopted.set(null);
    this.configRead = Promise.resolve();
  }

  private async readConfig(): Promise<void> {
    const controllerUrl = this.controllerUrl();
    if (!controllerUrl) return;
    try {
      const res = await this.fetch(`${controllerUrl}/config`);
      if (!res.ok) return;
      const config = (await res.json()) as SessionConfig;
      const repository = config.choreoRepositoryId;
      if (repository !== undefined && repository !== null && `${repository}`.trim()) {
        this._repositoryId.set(`${repository}`.trim());
      }
      if (config.choreoScenarioGuid?.trim()) {
        this._choreoScenarioGuid.set(config.choreoScenarioGuid.trim());
      }
      if (config.app?._guid) this._app.set({ _guid: config.app._guid, name: config.app.name });
    } catch {
      // The session still runs; only the build-time repository and choreo are left to go by.
    }
  }
}

/**
 * Whether two paths show the same page: their last two segments (`<repositoryId>/<appGuid>`)
 * agree, whether or not the app name or a base path is in front.
 */
function samePage(a: string, b: string): boolean {
  const tail = (path: string) => path.split('/').filter(Boolean).slice(-2).join('/');
  return tail(a) === tail(b);
}

function readStored(): StoredLaunch | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredLaunch>;
    return typeof value.sessionToken === 'string' && typeof value.path === 'string'
      ? { sessionToken: value.sessionToken, path: value.path }
      : null;
  } catch {
    return null;
  }
}

function writeStored(value: StoredLaunch): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Blocked storage: the token then lasts until the page is reloaded.
  }
}

function clearStored(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored.
  }
}
