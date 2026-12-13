import { Injectable, inject } from '@angular/core';
import { LEANSCOPE_FETCH } from '../../../leanscope/leanscope.config';
import { readSseFrames } from '../../../leanscope/sse-parser';
import { releasedFromInventory } from '../model/released-recordings';
import type { RecordingEntry } from '../model/repository-recording';

/** How long to wait for the session's first `inventory` frame. */
const INVENTORY_TIMEOUT_MS = 15_000;

/**
 * Reads which recordings are released from a session of the entry choreo: its first `inventory`
 * frame on `GET {controllerUrl}/events` (replayed to a late subscriber), then closes the stream.
 * Needs no login: the session token in `controllerUrl` authorizes it.
 */
@Injectable({ providedIn: 'root' })
export class ReleasedRecordingsService {
  private readonly fetch = inject(LEANSCOPE_FETCH);

  async read(controllerUrl: string, timeoutMs = INVENTORY_TIMEOUT_MS): Promise<RecordingEntry[]> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const res = await this.fetch(`${controllerUrl}/events`, {
        headers: { Accept: 'text/event-stream' },
        signal: abort.signal,
      });
      if (!res.ok || !res.body) throw new Error(`Die Sitzung antwortet nicht (${res.status}).`);
      for await (const frame of readSseFrames(res.body)) {
        if (frame.event === 'inventory') return releasedFromInventory(frame.data);
      }
      // The stream ended without one: the choreo keeps no inventory, so nothing is released.
      return [];
    } catch (err) {
      if (abort.signal.aborted) throw new Error('Die Sitzung hat die freigegebenen Aufzeichnungen nicht geschickt.');
      throw err;
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }
}
