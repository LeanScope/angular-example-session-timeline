import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppShell } from './app-shell';
import { LeanScopeAuthService } from '../../leanscope/leanscope-auth.service';
import { ShellContext } from './shell-context';

async function render(embedded: boolean) {
  TestBed.configureTestingModule({
    imports: [AppShell],
    providers: [
      provideRouter([]),
      { provide: LeanScopeAuthService, useValue: { signedIn: () => true, email: () => 'a@b.de', signOut: () => undefined } },
    ],
  });
  const context = TestBed.inject(ShellContext);
  Object.defineProperty(context, 'embedded', { value: embedded });
  context.crumbs.set([{ label: 'Gruppendiskussion', link: '/' }, { label: 'Leitfaden Flusskreuzfahrt' }]);
  const fixture = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('AppShell', () => {
  it('shows the header with logo and breadcrumb around the page', async () => {
    const el = await render(false);
    expect(el.querySelector('.header .logo')).not.toBeNull();
    const crumbs = [...el.querySelectorAll('.breadcrumb a, .breadcrumb .current')].map((c) => c.textContent?.trim());
    expect(crumbs).toEqual(['Home', 'Gruppendiskussion', 'Leitfaden Flusskreuzfahrt']);
    expect(el.querySelector('[aria-current=page]')?.textContent).toContain('Leitfaden');
    expect(el.querySelector('.sign-out')?.textContent).toContain('Abmelden');
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });

  it('runs the action of a crumb, and its "×" takes away what it names', async () => {
    const calls: string[] = [];
    TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [
        provideRouter([]),
        { provide: LeanScopeAuthService, useValue: { signedIn: () => false, email: () => null, signOut: () => undefined } },
      ],
    });
    TestBed.inject(ShellContext).crumbs.set([
      { label: 'Gruppendiskussion', action: () => calls.push('up') },
      { label: 'Leitfaden' },
      { label: 'Sitzung 3', remove: { label: 'Aufzeichnung schließen', action: () => calls.push('remove') } },
    ]);
    const fixture = TestBed.createComponent(AppShell);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.breadcrumb .crumb-action') as HTMLButtonElement).click();
    (el.querySelector('.breadcrumb [aria-label="Aufzeichnung schließen"]') as HTMLButtonElement).click();
    expect(calls).toEqual(['up', 'remove']);
    expect(el.querySelector('[aria-current=page]')?.textContent).toContain('Sitzung 3');
  });

  it('steps aside when embedded: only the page', async () => {
    const el = await render(true);
    expect(el.querySelector('.header')).toBeNull();
    expect(el.querySelector('router-outlet')).not.toBeNull();
  });
});

describe('ShellContext', () => {
  it('is not embedded in a top-level window without ?embedded', () => {
    expect(TestBed.inject(ShellContext).embedded).toBe(false);
  });
});
