import { TestBed } from '@angular/core/testing';
import type { Guide, Transcript } from '../model/study.model';
import { DiscussionUiState } from '../state/discussion-ui.state';
import { QuestionSidebar } from './question-sidebar';

const question = (key: string, code: string, text: string) => ({ key, code, text, tone: 1 });
const GUIDE = {
  title: 'Leitfaden',
  totalMinutes: 60,
  blocks: [
    { code: 'A', title: 'Einstieg', minutes: 10, questions: [question('q1', 'A1', 'Was ist Ihnen wichtig?')] },
    {
      code: 'B',
      title: 'Preise',
      minutes: 50,
      questions: [question('q2', 'B1', 'Was kostet es?'), question('q3', 'B2', 'Wer entscheidet?')],
    },
  ],
} as unknown as Guide;
const TRANSCRIPT: Transcript = {
  clips: [],
  badges: [
    { questionKey: 'q1', start: 0 },
    { questionKey: 'q2', start: 30 },
    { questionKey: 'q3', start: 60 },
  ],
  done: new Set(),
  duration: 90,
};

describe('QuestionSidebar', () => {
  const scrolled: (string | undefined)[] = [];
  const original = Element.prototype.scrollIntoView;
  beforeEach(() => {
    scrolled.length = 0;
    Element.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset['question']);
    };
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  async function setup() {
    TestBed.configureTestingModule({ providers: [DiscussionUiState] });
    const ui = TestBed.inject(DiscussionUiState);
    const fixture = TestBed.createComponent(QuestionSidebar);
    fixture.componentRef.setInput('guide', GUIDE);
    fixture.componentRef.setInput('transcript', TRANSCRIPT);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector<HTMLInputElement>('input[type=search]')!;
    const search = async (text: string) => {
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const rows = () => [...el.querySelectorAll<HTMLElement>('li[data-question]')].map((row) => row.dataset['question']);
    const dot = () => el.querySelector<HTMLElement>('.cursor')!;
    return { ui, fixture, el, field, search, rows, dot };
  }

  it('finds questions by text, code and block title', async () => {
    const { search, rows, el } = await setup();
    expect(rows()).toEqual(['q1', 'q2', 'q3']);
    await search('KOSTET');
    expect(rows()).toEqual(['q2']);
    await search('b2');
    expect(rows()).toEqual(['q3']);
    await search('preise');
    expect(rows()).toEqual(['q2', 'q3']);
    await search('zzz');
    expect(rows()).toEqual([]);
    expect(el.textContent).toContain('Keine Frage passt zu „zzz“');
  });

  it('hides rows only: what is open and where the timeline is stay', async () => {
    const { ui, search } = await setup();
    ui.openQuestionKey.set('q1');
    ui.cursorTime.set(31);
    await search('kostet');
    expect(ui.openQuestionKey()).toBe('q1');
    expect(ui.cursorTime()).toBe(31);
    expect(ui.hoverTime()).toBeNull();
  });

  it('a badge clicked on the timeline clears a search that hides its question, then scrolls to it', async () => {
    const { ui, fixture, field, search, rows } = await setup();
    await search('kostet');
    scrolled.length = 0;
    ui.revealQuestion('q2');
    await fixture.whenStable();
    expect(field.value).toBe('kostet');
    expect(scrolled).toEqual(['q2']);
    ui.revealQuestion('q3');
    await fixture.whenStable();
    expect(field.value).toBe('');
    expect(rows()).toEqual(['q1', 'q2', 'q3']);
    expect(scrolled.at(-1)).toBe('q3');
    // A search typed afterwards is not cleared by the badge clicked before.
    await search('wichtig');
    expect(rows()).toEqual(['q1']);
  });

  it('the dot goes with its question while that is filtered out, and comes back with it', async () => {
    const { ui, fixture, search, dot } = await setup();
    ui.cursorTime.set(61);
    await fixture.whenStable();
    expect(dot().hidden).toBe(false);
    await search('kostet');
    expect(dot().hidden).toBe(true);
    await search('');
    expect(dot().hidden).toBe(false);
  });

  it('scrubs along the questions on screen, and not at all where no timeline shows', async () => {
    const { ui, fixture, el, search } = await setup();
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 40, top: 0, height: 40 } as DOMRect);
    const groups = el.querySelector('.groups')!;
    const move = () => groups.dispatchEvent(new MouseEvent('mousemove', { clientX: 5, clientY: 10, bubbles: true }));
    await search('entscheidet');
    move();
    expect(ui.hoverTime()).toBe(60);
    groups.dispatchEvent(new MouseEvent('mouseleave'));
    expect(ui.hoverTime()).toBeNull();
    fixture.componentRef.setInput('scrub', false);
    await fixture.whenStable();
    move();
    groups.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 10, bubbles: true }));
    expect(ui.hoverTime()).toBeNull();
    expect(ui.cursorTime()).toBe(0);
    rect.mockRestore();
  });
});
