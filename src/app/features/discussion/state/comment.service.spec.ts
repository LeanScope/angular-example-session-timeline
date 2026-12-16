import { TestBed } from '@angular/core/testing';
import type { CommentResult, StepComment } from '../../../leanscope/agent-server.types';
import { CommentService } from './comment.service';
import { DiscussionService } from './discussion.service';

const comment = (guid: string, text = 'plausibel'): StepComment => ({ guid, stepGuid: 'step-1', text });

describe('CommentService', () => {
  const listComments = vi.fn<(step: string) => Promise<CommentResult<StepComment[]>>>();
  const addComment = vi.fn<(step: string, text: string) => Promise<CommentResult<StepComment>>>();
  const deleteComment = vi.fn<(step: string, guid: string) => Promise<CommentResult<void>>>();

  beforeEach(() => {
    listComments.mockReset().mockResolvedValue({ ok: true, value: [comment('c1')] });
    addComment.mockReset().mockImplementation(async (_s, text) => ({ ok: true, value: comment('c2', text) }));
    deleteComment.mockReset().mockResolvedValue({ ok: true, value: undefined });
    TestBed.configureTestingModule({
      providers: [
        CommentService,
        { provide: DiscussionService, useValue: { session: { listComments, addComment, deleteComment } } },
      ],
    });
  });

  it('reads a phrase once, and counts the phrases read', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    await comments.load('step-1');
    await comments.load('step-1');
    expect(listComments).toHaveBeenCalledTimes(1);
    expect(comments.thread('step-1').comments).toEqual([comment('c1')]);
    expect(comments.counts()).toEqual({ 'step-1': 1 });
    await comments.load('step-1', true);
    expect(listComments).toHaveBeenCalledTimes(2);
  });

  it('keeps what it read per recording', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    await comments.load('step-1');
    comments.show('rec-2');
    expect(comments.counts()).toEqual({});
    comments.show('rec-1');
    expect(comments.counts()).toEqual({ 'step-1': 1 });
  });

  it('adds and removes comments', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    await comments.load('step-1');
    expect(await comments.add('step-1', '  so reden Handwerker ')).toBe(true);
    expect(addComment).toHaveBeenCalledWith('step-1', 'so reden Handwerker');
    expect(comments.thread('step-1').comments?.map((c) => c.guid)).toEqual(['c1', 'c2']);
    expect(await comments.remove('step-1', 'c1')).toBe(true);
    expect(comments.thread('step-1').comments?.map((c) => c.guid)).toEqual(['c2']);
  });

  it('refuses an empty or too long text without asking the server', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    expect(await comments.add('step-1', '   ')).toBe(false);
    expect(comments.thread('step-1').error).toBe('Der Kommentar ist leer.');
    expect(await comments.add('step-1', 'x'.repeat(4001))).toBe(false);
    expect(addComment).not.toHaveBeenCalled();
  });

  it('asks to sign in when the session may not write, and shows other errors as they are', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    addComment.mockResolvedValueOnce({ ok: false, status: 403, code: 'no-write-credential', message: 'no' });
    expect(await comments.add('step-1', 'hallo')).toBe(false);
    expect(comments.thread('step-1').error).toBe('Melde dich an, um zu kommentieren.');

    listComments.mockResolvedValueOnce({ ok: false, status: 502, message: 'Could not read the comments.' });
    await comments.load('step-2');
    expect(comments.thread('step-2').error).toBe(
      'Der Kommentar konnte nicht gelesen werden (502): Could not read the comments.',
    );
    expect(comments.thread('step-2').comments).toBeNull();
  });

  it('drops a comment that is gone already', async () => {
    const comments = TestBed.inject(CommentService);
    comments.show('rec-1');
    await comments.load('step-1');
    deleteComment.mockResolvedValueOnce({ ok: false, status: 404, code: 'comment-not-found', message: 'gone' });
    expect(await comments.remove('step-1', 'c1')).toBe(true);
    expect(comments.thread('step-1')).toMatchObject({ comments: [], error: null });
  });
});
