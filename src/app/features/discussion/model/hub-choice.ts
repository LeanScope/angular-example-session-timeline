import type { AnswerPropertySchema, AnswerSchema, PendingQuestion } from '../../../leanscope/agent-server.types';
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

/**
 * The hub's choice when `question` is one, else `null`. A choice whose options carry their own
 * form (`inputSchema`) is a task's own question (the analysis asks "another question, or back?"),
 * never the hub's: the hub's needs are bare epics. Pure.
 */
export function hubChoiceOf(question: PendingQuestion | null | undefined): HubChoice | null {
  const field = question?.schema?.properties?.[HUB_CHOICE_FIELD];
  const entries = field?.oneOf;
  if (!question || !Array.isArray(entries)) return null;
  if (entries.some((o) => isSchema(o?.[OPTION_INPUT_SCHEMA]))) return null;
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

/**
 * The answer that leaves a task for the hub, else `null`. A task asks it either as its `back`
 * facet, or as the option of a need choice whose form is that facet (the analysis offers it after
 * every answer): `{ selectedNeed, needInput: { back } }`. Pure.
 */
export function backAnswerOf(
  question: PendingQuestion | null | undefined,
  inTaskChoice = false,
): Record<string, unknown> | null {
  const field = question?.schema?.properties?.[BACK_FIELD];
  if (field) return { [BACK_FIELD]: valueFor(field) };
  const option = optionAsking(question, BACK_FIELD);
  if (option) return { [HUB_CHOICE_FIELD]: option.value, [NEED_INPUT_FIELD]: { [BACK_FIELD]: valueFor(option.field) } };
  // A task's own choice may offer the way back as a bare option: picking it, the session asks
  // its `back` facet next (answered as above), or returns at once.
  const bare = inTaskChoice ? choiceEntriesOf(question).find((o) => isBackTitle(o.title)) : undefined;
  return bare ? { [HUB_CHOICE_FIELD]: bare.value } : null;
}

/** The analysis task's question field (🔎 Aufnahme befragen): free text, a 💬 Message facet. */
export const QUESTION_FIELD = 'message';

/**
 * Where a need choice puts the picked option's form (agent server `NEED_INPUT_FIELD`): beside
 * `selectedNeed`, never inside it.
 */
export const NEED_INPUT_FIELD = 'needInput';

/** The non-standard key on a `oneOf` entry that carries the option's own form. */
const OPTION_INPUT_SCHEMA = 'inputSchema';

/** How the session takes a question about the recording right now. */
export interface QuestionAsk {
  /** The longest question the field takes, when its schema says. */
  maxLength?: number;
  /** The answer that asks `text`. */
  answer(text: string): Record<string, unknown>;
  /**
   * Answered by picking an option of the task's own choice (the text rides along as its
   * `needInput`): the session may still ask for the text on its own afterwards.
   */
  viaOption?: boolean;
}

/**
 * When `question` takes a question about the recording: the analysis asks it as its `message`
 * form on entry, and afterwards through the option of its own need choice that is not the way
 * back ("Frage stellen"), answered `{ selectedNeed, needInput: { message } }` in one go. The
 * field is the option form's `message`, else its first text field, else `message` (the server
 * ignores `needInput` for an option without a form). A choice is only read as the task's own
 * with `inTaskChoice`. `null` when nothing asks for a question. Pure.
 */
export function questionAskOf(
  question: PendingQuestion | null | undefined,
  inTaskChoice = false,
): QuestionAsk | null {
  const properties = question?.schema?.properties;
  const direct = properties?.[QUESTION_FIELD];
  if (direct && !properties?.[HUB_CHOICE_FIELD]) {
    return { ...maxLengthOf(direct), answer: (text) => ({ [QUESTION_FIELD]: text }) };
  }
  const option = optionAsking(question, QUESTION_FIELD);
  if (option) {
    return {
      ...maxLengthOf(option.field),
      viaOption: true,
      answer: (text) => ({ [HUB_CHOICE_FIELD]: option.value, [NEED_INPUT_FIELD]: { [QUESTION_FIELD]: text } }),
    };
  }
  if (!inTaskChoice) return null;
  const entry = choiceEntriesOf(question).find((o) => !isBackTitle(o.title) && !formAsks(o.form, BACK_FIELD));
  if (!entry) return null;
  const field = textFieldOf(entry.form);
  return {
    ...(field ? maxLengthOf(field.schema) : {}),
    viaOption: true,
    answer: (text) => ({ [HUB_CHOICE_FIELD]: entry.value, [NEED_INPUT_FIELD]: { [field?.key ?? QUESTION_FIELD]: text } }),
  };
}

/** The enabled options of a need choice with their own forms, in the server's order. */
function choiceEntriesOf(
  question: PendingQuestion | null | undefined,
): { value: string; title: string; form?: AnswerSchema }[] {
  const entries = question?.schema?.properties?.[HUB_CHOICE_FIELD]?.oneOf;
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((o) => o?.['disabled'] !== true && typeof o?.const === 'string' && o.const.trim())
    .map((o) => {
      const form = o[OPTION_INPUT_SCHEMA];
      return {
        value: o.const as string,
        title: typeof o.title === 'string' ? o.title : '',
        ...(isSchema(form) ? { form } : {}),
      };
    });
}

function formAsks(form: AnswerSchema | undefined, key: string): boolean {
  return !!form?.properties?.[key];
}

/** The form's question field: `message`, else its first text field. */
function textFieldOf(form: AnswerSchema | undefined): { key: string; schema: AnswerPropertySchema } | null {
  const properties = form?.properties ?? {};
  if (properties[QUESTION_FIELD]) return { key: QUESTION_FIELD, schema: properties[QUESTION_FIELD] };
  for (const [key, schema] of Object.entries(properties)) {
    const types = Array.isArray(schema?.type) ? schema.type : [schema?.type];
    if (types.includes('string')) return { key, schema };
  }
  return null;
}

/** An option that leads back to the hub, by its title. */
function isBackTitle(title: string): boolean {
  return /zurück|übersicht|back|beend|fertig/i.test(title.normalize('NFC'));
}

/** The enabled need-choice option whose own form asks `key`, with that field. */
function optionAsking(
  question: PendingQuestion | null | undefined,
  key: string,
): { value: string; field: AnswerPropertySchema } | null {
  const entries = question?.schema?.properties?.[HUB_CHOICE_FIELD]?.oneOf;
  if (!Array.isArray(entries)) return null;
  for (const entry of entries) {
    const schema = entry?.[OPTION_INPUT_SCHEMA];
    if (entry?.['disabled'] === true || typeof entry?.const !== 'string' || !isSchema(schema)) continue;
    const field = schema.properties?.[key];
    if (field) return { value: entry.const, field };
  }
  return null;
}

function isSchema(value: unknown): value is AnswerSchema {
  return !!value && typeof value === 'object';
}

function maxLengthOf(field: AnswerPropertySchema): { maxLength?: number } {
  const max = Number(field['maxLength']);
  return Number.isFinite(max) && max > 0 ? { maxLength: max } : {};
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
  // Before browse: the analysis need speaks of the "gewählte" (chosen) recording too.
  if (/befrag|frage|analys/.test(title)) return 'analysis';
  if (/abspiel|anhör|play|listen/.test(title)) return 'play';
  if (/kommentier|comment/.test(title)) return 'comment';
  if (/wähl|auswahl|aussuch|durchsuch|browse|pick|choose/.test(title)) return 'browse';
  return null;
}
