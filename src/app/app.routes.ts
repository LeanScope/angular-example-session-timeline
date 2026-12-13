import { Routes } from '@angular/router';
import { HomePage } from './pages/home/home-page';
import { StarterLayout } from './pages/layout/starter-layout';
import { AppShell } from './features/shell/app-shell';
import { appGuard, authGuard } from './leanscope/auth.guard';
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
    // The app shell (header with logo and breadcrumb). To drop it, replace this route
    // by its children. Embedded in an iframe it steps aside on its own (see ShellContext).
    path: '',
    pathMatch: 'full',
    component: AppShell,
    // A file demo (`npm run demo:wahlplakate`, or `?demo=wahlplakate` as linked from the login)
    // opens without a login. A deployed app opened directly goes on to `/apps` (see entryGuard).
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
    // The app resources (Custom Agentic Session Apps) of this app the user reaches.
    path: 'apps',
    canActivate: [authGuard],
    loadComponent: () => import('./features/launch/launch-page').then((m) => m.LaunchPage),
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
  {
    // One app resource: `/<repositoryId>/<appGuid>`. LeanScope opens it with `?sessionToken=`
    // of the session it started; picked after login, the app starts that session itself.
    path: ':repositoryId/:appGuid',
    component: AppShell,
    canActivate: [appGuard],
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
    // The same with the app name in front (`/<name>/<repositoryId>/<appGuid>`): what a launch URL
    // looks like when the app is served at `/` (`npm start`) instead of under `/<name>/`.
    path: ':appName/:repositoryId/:appGuid',
    redirectTo: ':repositoryId/:appGuid',
  },
  { path: '**', redirectTo: '' },
];
