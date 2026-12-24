import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import type { PendingQuestion } from '../../../leanscope/agent-server.types';
import { provideSessionBinding } from '../../../leanscope/binding/session-binding';
import { DiscussionUiState } from './discussion-ui.state';
import { DISCUSSION_BINDING } from './session-areas';
import { DiscussionService } from './discussion.service';
import { SlotService } from './slot.service';

const fileQuestion = (guid: string, key: string): PendingQuestion => ({
  guid,
  question: 'An welchem Skript soll ich mich orientieren?',
  fieldKeys: [key],
  required: [],
  schema: { properties: { [key]: { type: 'string', format: 'data-url' } } },
});

function setup() {
  const pendingQuestion = signal<PendingQuestion | null>(null);
  const session = {
    pendingQuestion,
    choreoStack: signal([]),
    state: signal('asking'),
    values: signal({}),
    moveSupported: signal(false),
    addressChoreo: signal<string | null>(null),
    takeAddressChoreo: () => null,
    session: signal<unknown>({ sessionToken: 'tok' }),
    error: signal<string | null>(null),
    parkFile: vi.fn((file: File) => `pending://1/${file.name}`),
    submit: vi.fn(async () => {
      pendingQuestion.set(null);
      return true;
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideSessionBinding(DISCUSSION_BINDING),
      SlotService,
      DiscussionUiState,
      { provide: DiscussionService, useValue: { session } },
    ],
  });
  const slots = TestBed.inject(SlotService);
  const ui = TestBed.inject(DiscussionUiState);
  return { slots, ui, session, pendingQuestion };
}

const file = (name: string) => new File(['x'], name);

describe('SlotService', () => {
  it('highlights the place of an asked slot', () => {
    const { ui, pendingQuestion } = setup();
    pendingQuestion.set(fileQuestion('q1', 'document'));
    TestBed.tick();
    expect(ui.askedPlace()).toBe('interview-guide');

    pendingQuestion.set({ guid: 'q2', fieldKeys: ['moderator'], required: [] });
    TestBed.tick();
    expect(ui.askedPlace()).toBe('moderator');
  });

  it('answers the asked slot with a file dropped on its zone', async () => {
    const { slots, session, pendingQuestion } = setup();
    pendingQuestion.set(fileQuestion('q1', 'document'));
    TestBed.tick();

    slots.drop('interview-guide', [file('leitfaden.md')]);
    TestBed.tick();
    await vi.waitFor(() => expect(slots.jobsOf('interview-guide')[0]?.state).toBe('done'));
    expect(session.submit).toHaveBeenCalledWith({ document: 'pending://1/leitfaden.md' }, { submissionStep: 'q1' });
  });

  it('holds a file dropped early and hands it over when its slot is asked', async () => {
    const { slots, session, pendingQuestion } = setup();
    slots.drop('screener', [file('screener.xlsx')]);
    expect(slots.jobsOf('screener')[0].message).toContain('sobald danach gefragt');
    expect(session.submit).not.toHaveBeenCalled();

    pendingQuestion.set(fileQuestion('q3', 'screener'));
    TestBed.tick();
    await vi.waitFor(() =>
      expect(session.submit).toHaveBeenCalledWith({ screener: 'pending://1/screener.xlsx' }, { submissionStep: 'q3' }),
    );
  });

  it('does nothing for questions the app has no place for', () => {
    const { ui, pendingQuestion } = setup();
    pendingQuestion.set({ guid: 'q4', fieldKeys: ['message'], required: [] });
    TestBed.tick();
    expect(ui.askedPlace()).toBeNull();
  });
});
