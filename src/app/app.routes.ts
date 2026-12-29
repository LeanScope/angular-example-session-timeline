import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home-page';
import { StarterLayout } from './pages/layout/starter-layout';
import { authGuard, entryVariantGuard } from '@leanscope/app-kit-angular';
import { entryGuard } from './features/launch/entry.guard';

export const routes: Routes = [
  {
    // Sign-in with the user's LeanScope account. `authGuard` sends everyone here first, except
    // in a file demo (see `demoOrAuthGuard`).
    path: 'login',
    loadComponent: () => import('./features/login/login-page').then((m) => m.LoginPage),
    title: 'Anmelden',
  },
  {
    // Joins a running session with its token or address, pasted into a masked field, after the
    // login (`loginRequired`): the session then opens right away.
    path: 'connect',
    canActivate: [authGuard],
    loadComponent: () =>
      import('@leanscope/app-kit-angular/ui').then((m) => m.SessionConnectPage),
    title: 'Mit Session verbinden',
  },
  {
    // The same page on the start page's address, `/?variant=token`: an app resource with
    // `variant = token` opens there, and a web host has only `/` to serve. `variant=login` needs no
    // route: the start page's guard asks for the login.
    path: '',
    pathMatch: 'full',
    canMatch: [entryVariantGuard('token')],
    canActivate: [authGuard],
    loadComponent: () =>
      import('@leanscope/app-kit-angular/ui').then((m) => m.SessionConnectPage),
    title: 'Mit Session verbinden',
  },
  {
    // The start of the app opened directly (see entryGuard): the app resources whose theme names the
    // address this app runs at, in local development e.g. http://localhost:4201/. A tile opens the
    // app's address, `/?repo=…&app=…`.
    path: '',
    pathMatch: 'full',
    canMatch: [entryVariantGuard('apps')],
    canActivate: [authGuard],
    loadComponent: () => import('@leanscope/app-kit-angular/ui').then((m) => m.AppsPage),
    title: 'Apps',
  },
  {
    // The app shell of the kit (logo, breadcrumb, session light, account). To drop it, replace this route
    // by its children. Embedded in an iframe it steps aside on its own (see ShellContext).
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('@leanscope/app-kit-angular/ui').then((m) => m.AppShell),
    // An app address (`?repo=…&app=…[&choreo=…]`, see leanscope/app-address.ts) runs that app
    // resource. A file demo (`npm run demo:wahlplakate`, or `?demo=wahlplakate`) opens
    // without a login. Opened directly, the app goes on to `/?variant=apps` (see entryGuard).
    canActivate: [entryGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/discussion/discussion-page').then((m) => m.DiscussionPage),
        title: 'Gruppendiskussion',
      },
    ],
  },
  {
    // Every app resource (Custom Agentic Session App) the user reaches, of every address. For
    // local development: nothing links here.
    path: 'apps',
    canActivate: [authGuard],
    data: { scope: 'all', connectLink: true },
    loadComponent: () => import('@leanscope/app-kit-angular/ui').then((m) => m.AppsPage),
    title: 'Apps',
  },
  {
    // The starter's pages: what is missing in the setup, and a generic session view.
    path: '',
    component: StarterLayout,
    children: [
      { path: 'setup', component: HomePage, title: 'Setup · LeanScope MVP' },
      {
        path: 'session',
        canActivate: [authGuard],
        loadComponent: () => import('./pages/session/session-page').then((m) => m.SessionPage),
        title: 'Session · LeanScope MVP',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
