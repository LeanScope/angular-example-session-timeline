import { inject } from '@angular/core';
import type { LeanScopeSessionBinding, SessionBindingConfig, SessionStuck } from '../../../leanscope/binding/session-binding';
import { SLOT_PLACES, type SlotPlace } from '../model/slots';
import { DiscussionService } from './discussion.service';

/**
 * What the recordings app shows of its one hub session, as areas of the session binding
 * (`docs/session-binding.md`). Each is a task (an epic) of the hub, named by the `customId` of
 * its choreo, the ref the agent server itself writes on the URL (`choreo=`); no guid lives in code.
 *
 * - `home`: the hub itself asks what to do next,
 * - `browse`: pick a released recording (📂 Aufnahme wählen),
 * - `play`: listen to it (▶️ Aufnahme abspielen),
 * - `comment`: comment its phrases (🗒️ Aufnahme kommentieren),
 * - `analysis`: ask questions about it (🔎 Aufnahme befragen, the "Analyse" tab).
 */
export type AppArea = 'home' | 'browse' | 'play' | 'comment' | 'analysis';

/** The session's recording (`selectedRecording`), asked for by the browse task. */
export const RECORDING_SLOT = 'recording';
/** A question about the recording (`message`), asked for by the analysis task. */
export const QUESTION_SLOT = 'question';

/**
 * The page's binding to its session: declared once, here. The page provides it with
 * `provideSessionBinding(DISCUSSION_BINDING)`; every control goes through it.
 */
export const DISCUSSION_BINDING: SessionBindingConfig = {
  // The page's session (a child instance of its own), never the root one, which follows none here.
  session: () => inject(DiscussionService).session,
  areas: {
    // `legacyTitle`: DEPRECATED, for an agent server older than 0.210.0, which names no choreo on
    // the hub's options. `analysis` comes first: its need speaks of the "gewählte" recording too.
    analysis: { choreo: 'analyze-recording', legacyTitle: /befrag|frage|analys/i },
    play: { choreo: 'play-recording', legacyTitle: /abspiel|anhör|play|listen/i },
    comment: { choreo: 'comment-recording', legacyTitle: /kommentier|comment/i },
    browse: { choreo: 'pick-recording', legacyTitle: /wähl|auswahl|aussuch|durchsuch|browse|pick|choose/i },
  },
  slots: {
    [RECORDING_SLOT]: { key: 'selectedRecording', askedIn: 'browse' },
    // Not the page's alone: a director's free-text question uses `message` too, and only a chat
    // widget can answer that one.
    // `legacyTitle`: DEPRECATED. The analysis asks "Frage stellen" or "Zurück zur Übersicht" as a
    // choice whose options carry no form on an agent server older than 0.211.0 (see
    // `leaveLegacyTitle`).
    [QUESTION_SLOT]: { key: 'message', askedIn: 'analysis', host: false, legacyTitle: /frage|question|ask/i },
    // The discussion choreo's own inputs: a drop zone or a track head each, by the same key.
    ...Object.fromEntries(Object.keys(SLOT_PLACES).map((key) => [key, { key, host: false }])),
  },
  // DEPRECATED, with the slot's `legacyTitle` above: for an agent server older than 0.211.0. From
  // then on each option carries its need's form, which says what it asks without its title.
  // Remove both once every server the app meets is 0.211.0 or newer.
  leaveLegacyTitle: /zurück|übersicht|back|overview/i,
};

/** The session's recording as a guid; `null` for none. */
export function recordingOf(binding: LeanScopeSessionBinding): string | null {
  const value = binding.slot(RECORDING_SLOT).value();
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** The place of the discussion input the session asks for on its own right now, if it has one. */
export function askedPlaceOf(binding: LeanScopeSessionBinding): SlotPlace | null {
  for (const [key, place] of Object.entries(SLOT_PLACES)) {
    if (binding.slot(key).ask()?.alone) return place;
  }
  return null;
}

/** How an area reads in a sentence ("Die Sitzung ist noch in …"). */
const AREA_PLACE: Readonly<Record<string, string>> = {
  home: 'der Übersicht',
  browse: 'der Aufnahmewahl',
  play: 'der Wiedergabe',
  comment: 'den Kommentaren',
  analysis: 'der Analyse',
};

/** Why the session is not where the user wanted it, for `<ls-sync-notice>`. */
export function stuckText(stuck: SessionStuck): string {
  const where = stuck.sessionArea
    ? `Die Sitzung ist noch in ${AREA_PLACE[stuck.sessionArea] ?? stuck.sessionArea}`
    : 'Die Sitzung ist nicht gefolgt';
  const values = stuck.wanted.values ?? {};
  const what = RECORDING_SLOT in values ? 'die gewählte Aufnahme' : QUESTION_SLOT in values ? 'die Frage' : 'den Wechsel';
  const missing = stuck.reason === 'unavailable' && stuck.detail ? ` Es fehlt: ${stuck.detail}.` : '';
  return `${where} und hat ${what} nicht übernommen.${missing}`;
}
