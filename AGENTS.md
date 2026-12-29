# Agent instructions

This repository is a starter for an Angular MVP on LeanScope. The user forked it to build their own
app. Help them get from "connected" to "first working MVP screens".

## How the pieces fit

- **While you build (you):** the **LeanScope Agent Kit** plugin gives you skills and three MCP
  servers (`leanscope-admin`, `leanscope-graphql`, `leanscope-agents`, all on the LeanScope MCP
  Server). Use them to find or model a choreo, test-run it, and read the personas and user stories
  behind it.
- **While the app runs:** the Angular app talks to the **LeanScope Agent Server** REST + SSE API
  through `LeanScopeSessionService` of the library `@leanscope/app-kit-angular` (the **LeanScope
  App Kit**, installed from npm). The app never calls the MCP servers.

A **choreo** is a LeanScope Scenario that the agent server runs as a conversation between AI
personas and the user. The app starts a session of one choreo and shows it.

## Workflow

Go through these steps in order. Skip the ones that are already done, and tell the user which step
you're on.

1. **Connect.** Run the `leanscope-quickstart` skill. It checks the MCP servers and finds the
   repository from the user's token. Never ask the user for a repository id.
   - If the `leanscope-*` servers are missing: the plugin isn't installed yet. In Claude Code the
     user accepts the plugin prompt when a session starts in this folder (`.claude/settings.json`
     enables it), then starts a new session.
2. **Pick the choreo.** List the choreos in the repository and let the user pick one, or create one
   with the `model-a-choreo` skill when the user describes a new use case.
3. **Configure the app.** Ask the user to copy `.env.example` to `.env` and fill in the login values
   themselves (see "Secrets"). Repository and choreo are no settings: the app runs the app resource
   LeanScope opens it for, or locally the one picked on its start page (see "Launch from LeanScope classic"). While
   the choreo has no app resource yet, `.env` may name it for local development:
   `LEANSCOPE_CHOREO_SCENARIO_GUID` (its `_guid`) and `LEANSCOPE_REPOSITORY_ID`; give the user both
   values, and never hardcode them in `src/environments/environment.ts`.
   Nothing else is a setting: never add a `.env` name for a
   query or choreo guid. The app finds the queries it runs by their `key` among the resources the
   entry choreo links (`RepositoryResourcesService.guidsOf()`).
4. **Test-run it.** Run the choreo once with the `run-a-choreo` skill, so you and the user know
   what it asks and in which order before building screens.
5. **Plan the MVP.** Read the Scenario, its ScenarioSteps, Personas and UserStories through
   `leanscope-graphql` (`search_schema`, then `query_graphql`; never assume a field exists). From
   them, propose a short list of screens: what the user sees, what each one asks, which step of the
   choreo feeds it. Get the user's OK before building.
6. **Build.** Put each feature under `src/app/features/<feature>/` and add its route in
   `src/app/app.routes.ts`. Drive the session through `LeanScopeSessionService`, and bind every
   screen that stands for a part of the session through the session binding (see "Session
   binding"). Then run
   `npm start` and ask the user to try it at http://localhost:4201.
7. **Optional: a worker.** If a choreo step needs the user's own code to run on the server side
   (call an API, compute something), use the `write-a-worker` skill and put the worker in
   `leanscope-worker/`.

## Secrets

- The app holds no secret. Its user signs in with their LeanScope account
  (`LeanScopeAuthService`), and the agent server runs the session on its own keys when that user
  reaches the repository. Never add a token or an LLM key to the app's configuration again.
- `.env` (names in `.env.example`) holds the app's settings: login URL and anon key, brand, agent
  server. They are not secrets, but a user may also keep the token and LLM keys of your own MCP
  servers there. Never open, read, print or edit `.env`, not even to check a value. If you need to know
  which names are set, run `npx leanscope-env`: it lists names, never values. The
  `/setup` page of the running app also lists what's missing.
- `npm start` and `npm run build` pass the app's settings to Angular at build time
  (`LEANSCOPE_ENV` in `src/environments/environment.ts`); on a build server they come from its
  environment variables. Only the names in `APP_SETTINGS` of the package `@leanscope/app-kit-utils` get through.
  Don't add another way to load them.
- A demo's settings live in `demos/<name>/.env` (same names; see `demos/README.md`), and
  `npm run demo <name>` lays it over `.env` through the same build-time path. The same rules
  apply: never open, print or edit a demo's `.env`. You may edit the shared template
  `demos/.env.example`.
- Your own MCP servers get their token when the user enters it in the plugin's settings
  (`/plugin configure leanscope-agent-kit@leanscope`), or from `.env` with `npm run connect:claude`.
  If the `leanscope-*` servers reject the token, ask the user to do that again and start a new
  session. Never ask them to paste a token into the chat.
- Never commit `.env`. `.gitignore` already excludes it.
- Never put a token or key into `environment.ts`, a component, a test, a commit message or a
  build server's environment variables.
- The app can be deployed as a static site on any host. Every signed-in member of the
  repository then spends the agent server's keys; tell the user so before they deploy.
- Don't add a `.mcp.json` at the repository root: the plugin brings the servers, and a root file
  would register them twice in VS Code and Copilot.

## Launch from LeanScope classic

An app is installed in a repository as an **app resource** ("Custom Agentic Session App": entry
choreo, session arguments such as `sessionScope = account`). LeanScope classic launches its session
and opens the `uiBaseUrl` of the app's theme (an app →REFERENCES→ Theme edge; the app's choreos
attach none) with the app's address,
`?repo=<id>&app=<app ref>&choreo=<running choreo ref>&sessionToken=…`. The same address without a
token launches the app for the signed-in user; opened directly, the app lists
the app resources that open at its own address (`/?variant=apps`) after login; `/?variant=token` takes a session token. `&supportMode=off|reactive|proactive|dev` on that address keeps the agent
server's support widget on the page for the whole session (anything but `off`); the app carries it
through every navigation and launch (`docs/apps-contract.md`). `AppAddress` (`@leanscope/app-kit-angular`) is the only place that knows
this URL scheme; `LeanScopeLaunch` knows which way the app was opened and which repository and
choreo follow from it. Read the repository through `RepositoryResourcesService` and drive the
session through `LeanScopeSessionService`, so every way keeps working. A hub choreo enters its
tasks inside the one session: follow `choreoStack`, never start a second session for a task.
Contract: `docs/apps-contract.md`; hosting: `docs/hosting-apps.md`.

## Session binding

The session is the single source of truth for what a screen shows of it. `LeanScopeSessionBinding`
(`@leanscope/app-kit-angular/binding`, `docs/session-binding.md`) is the one mechanism for that:

- Declare with `provideSessionBinding({ areas, slots })` which **area** of the screen stands for
  which choreo (by its `customId`) and which **slot** for which field key. One table per app,
  in the feature (`features/discussion/state/session-areas.ts`).
- Show `binding.screenArea()` and `binding.slot(id).value()`. Never keep a copy of "where the
  session is" or "what was picked" in a component.
- A control never calls `session.submit()` to move the session or to set such a value: it calls
  `area(id).enter()` or `slot(id).set(value)`. Use `[lsArea]` for tabs and `<ls-sync-notice>` for
  the "did not follow" notice.
- Never read an option's title to find out where it leads: the server says so (`x-choreo`).
- A form for a question the app has no control for (`ls-pending-step-form`) still submits itself.

## Angular conventions

- Angular 22, standalone components, zoneless, signals.
- Use `ChangeDetectionStrategy.OnPush`, `input()` / `output()`, `inject()` and the built-in control
  flow (`@if`, `@for`, `@switch`).
- Use reactive forms for forms. The `ls-pending-step-form` component renders any pending question
  and is a good start.
- No UI library is installed. Add one only if the user asks for it.
- The generic code (session, login, launch, binding, generic UI, design system) is the library
  `@leanscope/app-kit-angular`. Never edit it under `node_modules/` and never copy it into the app.
  If it lacks something, say so: the change belongs in its repository
  (github.com/LeanScope/leanscope-app-kit), and the app then takes the new version.
  Put app-specific code in `src/app/features/`.
- Before you say you're done, run `npm test -- --watch=false` and `npm run build`. Both must pass.

## Agent Server API, in brief

`LeanScopeSessionService` already covers these routes. Read the types the library exports
(`node_modules/@leanscope/app-kit-angular/types/`) for the shapes. Full docs: https://dev.api.agents.leanscope.ai/api/v1/docs

| Call | What it does |
|---|---|
| `POST /api/v1/sessions` (Bearer: the user's login, plus `choreoRepositoryId`) | Creates a session → `sessionToken`, `controllerUrl`, `uiUrl` |
| `POST /api/v1/apps/{app ref}/launch` (Bearer: the user's login) | Launches (or resumes) an app's session → `sessionToken`, `controllerUrl`, `url` |
| `GET {controllerUrl}/history` | The steps recorded before the app connected |
| `GET {controllerUrl}/events` | SSE stream: `step`, `gate`, `choreo` (the running choreo stack), `answers` (what the session holds, by field key), `theme`, `session_ending`, `error`, … |
| `GET {controllerUrl}/steps/pending` | What the session asks right now, with a JSON Schema |
| `POST {controllerUrl}/submit` | Answers the pending question with JSON matching that schema |
| `POST {controllerUrl}/choreo` | Moves the session to a task of its hub, body `{ choreo: <ref> }` (agent server 0.211.0; the session binding calls it) |
| `GET {controllerUrl}/choreo/resources` | What the session may read: `{ guid, name, key, types }`. Find a query by its `key`, never by a guid in `.env` |
| `POST {controllerUrl}/queries/{guid}` | Runs a published Query resource the choreo links, body `{ variables }` (no ad-hoc documents) |
| `GET {controllerUrl}/theme` | The theme the session is bound to (then `theme` frames on `/events`) |
| `POST` / `DELETE {controllerUrl}/speak` | Speaks a step of a recording in its persona's voice |
| `GET` / `POST {controllerUrl}/steps/{step}/comments`, `DELETE …/comments/{comment}` | Comments on a step of a recording |
| `GET {controllerUrl}/recordings/{scenario}/comments` | The comments on every step of a recording, in one read |

Only `POST /api/v1/sessions` and the `/api/v1/apps` routes need the login. The session routes are authorized by the
`sessionToken` in the URL.
