import { Injectable, inject } from '@angular/core';
import type {
  AppLaunchRequest,
  AppLaunchResponse,
  AppSummary,
  AppsResponse,
} from './agent-server.types';
import { LEANSCOPE_CONFIG, LEANSCOPE_FETCH } from './leanscope.config';
import { LeanScopeAuthService } from './leanscope-auth.service';

/**
 * The app resources (Custom Agentic Session Apps) the signed-in user reaches, as the agent
 * server lists and launches them. Contract: docs/apps-contract.md.
 *
 *   list(name)                    → GET  /api/v1/apps?name=<name>        (Bearer: the login)
 *                                   in every repository the login reaches
 *   launch(guid, repositoryId, …) → POST /api/v1/apps/<guid>/launch      (Bearer: the login)
 *                                   starts the app's session on the server's keys
 *
 * LeanScope classic uses the same two routes for its home screen.
 */
@Injectable({ providedIn: 'root' })
export class LeanScopeAppsService {
  private readonly config = inject(LEANSCOPE_CONFIG);
  private readonly fetch = inject(LEANSCOPE_FETCH);
  private readonly auth = inject(LeanScopeAuthService);

  /** The app resources with this `name` (all of them when empty), sorted by repository and title. */
  async list(name = ''): Promise<AppSummary[]> {
    const query = name.trim() ? `?name=${encodeURIComponent(name.trim())}` : '';
    const res = await this.call(`apps${query}`);
    const body = (await res.json()) as AppsResponse;
    return [...(body.apps ?? [])].sort(
      (a, b) =>
        (a.repositoryName ?? `${a.repositoryId}`).localeCompare(b.repositoryName ?? `${b.repositoryId}`) ||
        a.title.localeCompare(b.title),
    );
  }

  /** Starts the session of an app resource. */
  async launch(
    appGuid: string,
    repositoryId: string,
    overrides?: AppLaunchRequest['overrides'],
  ): Promise<AppLaunchResponse> {
    const repository = Number(repositoryId);
    if (!Number.isInteger(repository)) throw new Error(`Not a repository id: "${repositoryId}".`);
    const body: AppLaunchRequest = { repositoryId: repository, ...(overrides ? { overrides } : {}) };
    const res = await this.call(`apps/${encodeURIComponent(appGuid.trim())}/launch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as AppLaunchResponse;
  }

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const base = this.config.agentServerUrl.trim().replace(/\/+$/, '');
    const bearer = await this.auth.bearer();
    const res = await this.fetch(`${base}/api/v1/${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${bearer}` },
    });
    if (!res.ok) throw new AppsError(res.status, await errorText(res));
    return res;
  }
}

/** A refused or failed apps request. `status` 404 on `list` means the agent server has no apps yet. */
export class AppsError extends Error {
  constructor(
    readonly status: number,
    detail: string,
  ) {
    super(`The agent server answered ${status}${detail ? `: ${detail}` : ''}`);
  }
}

async function errorText(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const body = JSON.parse(text) as { error?: { message?: string } | string };
    return (typeof body.error === 'string' ? body.error : body.error?.message) ?? text.slice(0, 200);
  } catch {
    return text.slice(0, 200);
  }
}
