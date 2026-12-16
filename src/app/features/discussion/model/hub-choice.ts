import type { AnswerPropertySchema, PendingQuestion } from '../../../leanscope/agent-server.types';
import type { HubView } from '../state/hub-view';

/**
 * The hub's question "Was möchtest du tun?" (agent server 0.200.0): a need choice, answered with
 * `{ selectedNeed: <option const> }`. Each option is an epic the session enters (browse, play,
 * comment). Options come from the step's schema every time, never from code: the server
 * recomputes `disabled` every hub round (🚦 Precondition: play and comment wait for a recording).
 */
export const HUB_CHOICE_FIELD = 'selectedNeed';

/** The facet a task (play, comment) ends on: answering it goes back to the hub. */
export const BACK_FIELD = 'back';

export interface HubOption {
  /** What to submit as `selectedNeed`. */
  value: string;
  title: string;
  description?: string;
  /** Offered, but not open yet: shown greyed out, never submitted (the server would refuse it). */
  disabled: boolean;
}

export interface HubChoice {
  /** The step that asks. */
  stepGuid: string;
  /** The question, as the schema titles it. */
  prompt: string;
  options: HubOption[];
}

/** The browse task's field: the recording picked (`{ selectedRecording: guid }`). */
export const RECORDING_FIELD = 'selectedRecording';

/**
 * When `question` asks for a recording (the browse task): the one picked so far, from the
 * question's prefill or its field's `default` (`null` for none yet). `undefined` when it asks
 * for something else. Pure.
 */
export function recordingAskedBy(question: PendingQuestion | null | undefined): string | null | undefined {
  const field = question?.schema?.properties?.[RECORDING_FIELD];
  if (!question || !field) return undefined;
  for (const value of [question.prefill?.[RECORDING_FIELD], field.default]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/**
 * The recording the session picked last: the latest human answer (`line`, JSON: the review
 * envelope's `data`, or the bare answer) that carries `selectedRecording`. It survives a resume, as the history replays it. `null` for none. Pure.
 */
export function keptRecordingOf(
  steps: readonly { actorSymbolRef?: string | null; line?: string | null }[],
): string | null {
  for (let i = steps.length - 1; i >= 0; i--) {
    const { actorSymbolRef, line } = steps[i] ?? {};
    if (actorSymbolRef !== 'human' || !line?.trim().startsWith('{')) continue;
    try {
      // A form's answer is recorded in an envelope: `{ kind: 'review', schema, data }`.
      const answer = JSON.parse(line) as { data?: Record<string, unknown> } & Record<string, unknown>;
      const value = answer?.data?.[RECORDING_FIELD] ?? answer?.[RECORDING_FIELD];
      if (typeof value === 'string' && value.trim()) return value.trim();
    } catch {
      // Not JSON after all: no answer of the browse task.
    }
  }
  return null;
}

/** The hub's choice when `question` is one, else `null`. Pure. */
export function hubChoiceOf(question: PendingQuestion | null | undefined): HubChoice | null {
  const field = question?.schema?.properties?.[HUB_CHOICE_FIELD];
  const entries = field?.oneOf;
  if (!question || !Array.isArray(entries)) return null;
  const options = entries
    .filter((o) => typeof o?.const === 'string' && o.const.trim())
    .map(
      (o): HubOption => ({
        value: o.const as string,
        title: (typeof o.title === 'string' && o.title.trim()) || (o.const as string),
        ...(typeof o['description'] === 'string' && o['description'].trim() ? { description: o['description'].trim() } : {}),
        disabled: o['disabled'] === true,
      }),
    );
  if (!options.length) return null;
  const prompt = field?.title?.trim() || question.schema?.title?.trim() || question.question?.trim() || 'Was möchtest du tun?';
  return { stepGuid: question.guid, prompt, options };
}

/** The answer that leaves a task for the hub, when `question` asks the `back` facet; else `null`. Pure. */
export function backAnswerOf(question: PendingQuestion | null | undefined): Record<string, unknown> | null {
  const field = question?.schema?.properties?.[BACK_FIELD];
  if (!field) return null;
  return { [BACK_FIELD]: valueFor(field) };
}

/** A valid value for a `back` field, whatever type the author gave it. */
function valueFor(field: AnswerPropertySchema): unknown {
  const option = [...(field.oneOf ?? []), ...(field.anyOf ?? [])].find((o) => o && o['disabled'] !== true && o.const !== undefined);
  if (option) return option.const;
  if (field.enum?.length) return field.enum[0];
  if (field.default !== undefined) return field.default;
  const types = Array.isArray(field.type) ? field.type : [field.type];
  if (types.includes('boolean')) return true;
  if (types.includes('number') || types.includes('integer')) return 1;
  return 'zurück';
}

/**
 * Where an option probably leads, by its title, to show that view while the switch is on its way
 * (4–6 s). Only a hint: the option's `const` is a need or step guid, not the choreo it enters, and
 * the next `choreo` frame says what really runs. `null` when the title gives no hint. Pure.
 */
export function viewHintOf(option: Pick<HubOption, 'title'>): Exclude<HubView, 'hub'> | null {
  const title = option.title.normalize('NFC').toLowerCase();
  if (/abspiel|anhör|play|listen/.test(title)) return 'play';
  if (/kommentier|comment/.test(title)) return 'comment';
  if (/wähl|auswahl|aussuch|durchsuch|browse|pick|choose/.test(title)) return 'browse';
  return null;
}
