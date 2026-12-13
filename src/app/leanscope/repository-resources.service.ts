import { Injectable, inject } from '@angular/core';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';
import { LeanScopeLaunch } from './leanscope-launch.service';

/**
 * Reads the app's repository (`LeanScopeLaunch.repositoryId`: the launched session's, the picked
 * app's, else LEANSCOPE_REPOSITORY_ID), with whichever credential reaches it:
 *
 * - **Signed in**: the login JWT as Bearer and `?repositoryId=<id>`, because a login names no
 *   repository (see the agent server's tasks/todo-login-jwt-repository-reads.md).
 * - **Opened by LeanScope without a login**: the session token. The same reads go to the
 *   launched session's own routes (`…/sessions/<token>/queries`, `…/resources/…`); the server
 *   fixes the repository to the session's, so none is named.
 *
 * The reads:
 *
 *   query(document, variables)  → POST /api/v1/queries               (Bearer)
 *                                 The caller's own read query, run against that
 *                                 repository. It declares `$repositoryId: Int!`; the server
 *                                 fills it in. Only `query` operations run. Returns the GraphQL
 *                                 `data` as is; the caller maps the fields.
 *   file(resource, file)        → GET /api/v1/resources/<resourceGuid>/files/<fileGuid>
 *                                 (Bearer) → a blob URL and the file's MIME type (the
 *                                 response's `Content-Type`). A file is reached through the
 *                                 resource that lists it in its `fileRefs`.
 *   fileUrl(resource, file)     → the same, the blob URL only.
 *
 * Unlike `LeanScopeSessionService.runQuery` (a published query, by guid), this needs no session
 * of the choreo to have run on the server.
 *
 * Private files can't be an `<img src>` (an image request sends no Bearer), so a file is fetched
 * with it and handed out as a blob URL. Revoke it with `URL.revokeObjectURL` when it is
 * no longer shown.
 */
/** A fetched file: a blob URL to show it, and its own MIME type ('' when the server names none). */
export interface RepositoryFile {
  url: string;
  mimeType: string;
}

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

  async query<T = unknown>(document: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await this.call('queries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: document, variables }),
    });
    const body = (await res.json()) as { data?: T; errors?: { message?: string }[] };
    if (body.errors?.length) throw new Error(body.errors.map((e) => e.message ?? 'unknown error').join('; '));
    return body.data as T;
  }

  async file(resourceGuid: string, fileGuid: string): Promise<RepositoryFile> {
    const res = await this.call(
      `resources/${encodeURIComponent(resourceGuid.trim())}/files/${encodeURIComponent(fileGuid.trim())}`,
    );
    const blob = await res.blob();
    // "image/png; charset=…" → "image/png"
    return { url: URL.createObjectURL(blob), mimeType: blob.type.split(';')[0].trim().toLowerCase() };
  }

  async fileUrl(resourceGuid: string, fileGuid: string): Promise<string> {
    return (await this.file(resourceGuid, fileGuid)).url;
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
