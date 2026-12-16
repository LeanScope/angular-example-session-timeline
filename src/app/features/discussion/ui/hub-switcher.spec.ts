import { TestBed } from '@angular/core/testing';
import { hubChoiceOf, type HubOption } from '../model/hub-choice';
import type { PendingQuestion } from '../../../leanscope/agent-server.types';
import { HubSwitcher } from './hub-switcher';

/** The hub's question, play and comment gated until a recording is picked. */
const hubQuestion = (gated: boolean): PendingQuestion => ({
  guid: 'hub-step',
  fieldKeys: ['selectedNeed'],
  required: ['selectedNeed'],
  schema: {
    type: 'object',
    properties: {
      selectedNeed: {
        type: 'string',
        title: 'Was möchtest du tun?',
        oneOf: [
          { const: 'need-browse', title: 'Aufnahme wählen', disabled: false },
          { const: 'need-play', title: 'Abspielen', disabled: gated },
          { const: 'need-comment', title: 'Kommentieren', disabled: gated },
        ],
      },
    },
  },
});

async function render(gated: boolean, submitting: string | null = null) {
  const fixture = TestBed.createComponent(HubSwitcher);
  fixture.componentRef.setInput('choice', hubChoiceOf(hubQuestion(gated))!);
  fixture.componentRef.setInput('submitting', submitting);
  const picked: HubOption[] = [];
  fixture.componentInstance.picked.subscribe((o) => picked.push(o));
  await fixture.whenStable();
  const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button.option')];
  return { fixture, picked, buttons };
}

describe('HubSwitcher', () => {
  it('shows every offered task and greys out the disabled ones, which cannot be picked', async () => {
    const { fixture, picked, buttons } = await render(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toBe('Was möchtest du tun?');
    expect(buttons.map((b) => b.querySelector('.title')?.textContent)).toEqual(['Aufnahme wählen', 'Abspielen', 'Kommentieren']);
    expect(buttons.map((b) => b.disabled)).toEqual([false, true, true]);
    expect(buttons[1].classList).toContain('inert');
    expect(buttons[1].getAttribute('aria-disabled')).toBe('true');

    buttons[1].click();
    buttons[2].click();
    expect(picked).toEqual([]);

    buttons[0].click();
    expect(picked.map((o) => o.value)).toEqual(['need-browse']);
  });

  it('enables play and comment once the server does', async () => {
    const { picked, buttons } = await render(false);
    expect(buttons.map((b) => b.disabled)).toEqual([false, false, false]);
    buttons[1].click();
    expect(picked.map((o) => o.value)).toEqual(['need-play']);
  });

  it('takes no second pick while one is submitted', async () => {
    const { picked, buttons } = await render(false, 'need-play');
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons[1].getAttribute('aria-busy')).toBe('true');
    buttons[0].click();
    expect(picked).toEqual([]);
  });
});
