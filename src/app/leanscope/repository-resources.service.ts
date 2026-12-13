import { Injectable, inject } from '@angular/core';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { LeanScopeLaunch } from './leanscope-launch.service';

/**
 * Runs the PUBLISHED queries of the app's repository (`LeanScopeLaunch.repositoryId`: the launched
 * session's, the picked app's, else LEANSCOPE_REPOSITORY_ID), by guid, with whichever credential
 * reaches it:
 *
 *   run(queryGuid, variables)
 *     - **Opened by LeanScope without a login**: `POST …/sessions/<token>/queries/<guid>` with
 *       `{ variables }` and nothing else. The session is the capability: it may run the Query
 *       resources its choreo links (a query bundle counts), and the Query decides which of the
 *       session's repositories it reads.
 *     - **Signed in**: `POST /api/v1/queries/<guid>?repositoryId=<id>` with the login as Bearer
 *       (deprecated on the server, still working), because a login names no repository.
 *
 * Either way the server injects `$repositoryId`; the result is the GraphQL `data` as is, and the
 * caller maps the fields. No ad-hoc documents and no private file route: a resource's image comes
 * with its public URL (`image_.fullSizePublicUrl`).
 */
@Injectable({ providedIn: 'root' })
export class RepositoryResourcesService {
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly fetch = inject(LEANSCOPE_FETCH);
  private readonly auth = inject(LeanScopeAuthService);
  private readonly launch = inject(LeanScopeLaunch);

  /** True when a credential reaches a repository, so the reads can be tried. */
  get available(): boolean {
    if (!this.config.agentServerUrl.trim()) return false;
    switch (this.launch.mode()) {
      case 'login':
        // Opened by LeanScope, the session's config names the repository a moment later.
        return !!this.launch.repositoryId() || !!this.launch.sessionToken();
      case 'session':
        return true;
      default:
        return false;
    }
  }

  async run<T = unknown>(queryGuid: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await this.call(`queries/${encodeURIComponent(queryGuid.trim())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables }),
    });
    const body = (await res.json()) as { data?: T; errors?: { message?: string }[] };
    if (body.errors?.length) throw new Error(body.errors.map((e) => e.message ?? 'unknown error').join('; '));
    return body.data as T;
  }

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    await this.launch.ready();
    const res =
      this.launch.mode() === 'login' ? await this.withLogin(path, init) : await this.withSession(path, init);
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`The repository did not answer (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`);
    }
    return res;
  }

  private async withLogin(path: string, init: RequestInit): Promise<Response> {
    const base = this.config.agentServerUrl.replace(/\/+$/, '');
    const bearer = await this.auth.bearer();
    const repositoryId = this.launch.repositoryId();
    if (!repositoryId) throw new Error('No repository is connected (LEANSCOPE_REPOSITORY_ID).');
    return this.fetch(`${base}/api/v1/${path}?repositoryId=${encodeURIComponent(repositoryId)}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${bearer}` },
    });
  }

  /** The launched session's routes: its token authorizes them, and they read its repository. */
  private async withSession(path: string, init: RequestInit): Promise<Response> {
    const controllerUrl = this.launch.controllerUrl();
    if (!controllerUrl) throw new Error('Sign in to LeanScope to read the repository.');
    return this.fetch(`${controllerUrl}/${path}`, init);
  }
}
