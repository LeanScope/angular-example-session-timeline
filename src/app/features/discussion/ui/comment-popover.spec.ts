import { TestBed } from '@angular/core/testing';
import type { StepComment } from '@leanscope/app-kit-angular';
import { CommentService } from '../state/comment.service';
import { CommentPopover } from './comment-popover';

async function render(comments: StepComment[], add = vi.fn(async () => true)) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CommentService,
        useValue: { thread: () => ({ comments, loading: false, saving: false, error: null }), add },
      },
    ],
  });
  const fixture = TestBed.createComponent(CommentPopover);
  fixture.componentRef.setInput('stepGuid', 'step-1');
  fixture.componentRef.setInput('anchor', { top: 100, bottom: 120, left: 100 });
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('CommentPopover', () => {
  it('shows the author’s picture, which writes them an e-mail; a comment without an author has none', async () => {
    const { el } = await render([
      { guid: 'c1', stepGuid: 'step-1', text: 'plausibel', userEmail: 'anna.berg@example.com' },
      { guid: 'c2', stepGuid: 'step-1', text: 'zu lang' },
    ]);
    const [signed, anonymous] = [...el.querySelectorAll('li')];
    const author = signed.querySelector<HTMLAnchorElement>('a.author')!;
    expect(author.getAttribute('href')).toBe('mailto:anna.berg@example.com');
    expect(author.getAttribute('aria-label')).toBe('E-Mail an anna.berg@example.com');
    expect(author.textContent?.trim()).toBe('AB');
    expect(anonymous.querySelector('a')).toBeNull();
  });

  it('shows the speaker’s portrait beside the name, and the initials when it does not load', async () => {
    const { fixture, el } = await render([]);
    fixture.componentRef.setInput('speaker', 'Karl · 14:19');
    fixture.componentRef.setInput('initials', 'KA');
    fixture.componentRef.setInput('image', 'https://example.com/karl.jpg');
    await fixture.whenStable();
    const speaker = el.querySelector('.speaker')!;
    expect(speaker.querySelector('img')!.getAttribute('src')).toBe('https://example.com/karl.jpg');
    expect(speaker.textContent?.trim()).toBe('Karl · 14:19');
    speaker.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(speaker.querySelector('img')).toBeNull();
    expect(speaker.querySelector('.portrait')!.textContent).toBe('KA');
  });

  it('an address cannot add anything to the e-mail', async () => {
    const { el } = await render([
      { guid: 'c1', stepGuid: 'step-1', text: 'x', userEmail: 'a?bcc=b@example.com' },
    ]);
    expect(el.querySelector('a.author')!.getAttribute('href')).toBe('mailto:a%3Fbcc%3Db@example.com');
  });

  it('keeps the text when the comment was not stored', async () => {
    const { fixture, el } = await render([], vi.fn(async () => false));
    const field = el.querySelector('textarea')!;
    field.value = 'hallo';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(field.value).toBe('hallo');
  });
});
