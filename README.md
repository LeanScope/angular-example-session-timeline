# LeanScope Agent Kit – Quickstart for Angular Devs

Fork this repository to build a minimum viable Angular app on LeanScope. A coding agent with the
**LeanScope Agent Kit** helps you pick or model a choreo and build screens around it. The app runs
the choreo through the **LeanScope Agent Server**.

```
 While you build                              While the app runs
 ───────────────                              ──────────────────
 Coding agent (Claude Code, …)                This Angular app
   └─ LeanScope Agent Kit plugin                └─ LeanScopeSessionService
        └─ LeanScope MCP Server                      └─ LeanScope Agent Server (REST + SSE)
             (models, test-runs and reads             (runs the choreo: AI personas
              your choreos)                            talk with your user)
```

A **choreo** is a LeanScope Scenario that the agent server plays out as a conversation between AI
personas and the user. Out of the box the app starts a session of one choreo, shows the
conversation and renders a form for each question. Your MVP screens go on top of that.

## What you need

- Node.js 22.22.3+, 24.15+ or 26+ (`nvm use` reads `.nvmrc`)
- A LeanScope account that is a member of the repository your choreos live in. The app's users
  sign in with theirs; the agent server then runs the session on its own LLM keys.
- For your coding agent only: a LeanScope **personal team-repos access token**
  (https://app.leanscope.ai/ → your avatar, top-right) and an LLM key for its test runs. They
  belong in the agent's plugin, not in the app.
- A coding agent. Claude Code is set up already; other clients are covered below.

## Get started

1. **Create your copy:** click **Use this template** on GitHub (or fork), then clone it.
2. **Install:** `npm install`
3. **Fill in `.env`.** Copy `.env.example` to `.env` and fill in the login's URL and anon key
   yourself, not through the agent. `.env` is gitignored, and neither value is a secret.
4. **Connect your coding agent.** Open the folder in Claude Code (CLI or the VS Code extension).
   `.claude/settings.json` enables the Agent Kit plugin and keeps it up to date: Claude Code pulls
   new versions on startup. To pull one right away, run `npm run update:plugin`.
   - Accept the plugin install when the session starts, and enter your token and LLM key when it
     asks (later: `/plugin configure leanscope-agent-kit@leanscope`). They go into your OS keychain.
   - Start a new session. `/mcp` should now list `leanscope-admin`, `leanscope-graphql` and
     `leanscope-agents`, all connected.
5. **Ask your agent:**
   > Set up LeanScope in this project and help me build an MVP for my choreo.

   It follows [AGENTS.md](AGENTS.md):
   1. connect
   2. pick or model a choreo; while it has no app resource yet, `.env` names it for local
      development (see [Replay a choreo from the app](#replay-a-choreo-from-the-app))
   3. test-run it
   4. propose screens
   5. build them
6. **Run:** `npm start`, then open http://localhost:4201, sign in with your LeanScope account
   and click **Start session**. Saving `.env`
   while it runs restarts the dev server with the new values.

## Project layout

```
.env.example                   names of the app's settings; copy to .env (gitignored) and
                               fill in
.claude/settings.json          enables the LeanScope Agent Kit plugin for Claude Code
AGENTS.md, CLAUDE.md           instructions and workflow for coding agents
src/environments/
  environment.ts               agent server URL, locale (committed); the settings from .env
                               are added at build time
node_modules/@leanscope/
  app-kit-angular/             the library the app is built on (its own repository:
                               github.com/LeanScope/leanscope-app-kit):
                               session, login, launch, app address       (main entry point)
                               session binding: areas and slots          (/binding)
                               <ls-pending-step-form>, <ls-transcript>,
                               <ls-support-widget>, [lsArea]             (/ui)
                               ds-button, ds-icon, …, BrandService        (/design-system)
src/app/pages/                 home and session pages
src/app/features/              your MVP's screens
```

## Use the session in your own screens

```ts
@Component({ /* … */ })
export class OnboardingPage {
  protected readonly session = inject(LeanScopeSessionService);

  // session.state()            'idle' | 'connecting' | 'waiting' | 'working' | 'asking' | 'ended' | 'error'
  // session.steps()            the conversation so far
  // session.pendingQuestion()  what the session asks right now (question text + JSON Schema)
  // session.error(), session.endReason()

  start() { return this.session.start({ initialInput: { company: 'ACME' } }); }
  answer(value: Record<string, unknown>) { return this.session.submit(value); }
}
```

### Screens that follow the session

When a screen stands for a part of the session (a tab for a task of a hub choreo, a picked item
for one of its answers), don't answer the session from the control. Declare the binding once and
let it keep both sides together:

```ts
providers: [
  provideSessionBinding({
    areas: { browse: 'pick-recording', analysis: 'ask-recording' },   // area → choreo ref
    slots: { recording: { key: 'selectedRecording', askedIn: 'browse' } },
  }),
]
```

```html
<button lsArea="analysis">Analysis</button>
<ls-sync-notice />
```

```ts
binding.screenArea();                     // the area to show
binding.slot('recording').value();        // what the session holds
binding.slot('recording').set(guid);      // takes the session there and hands it over
```

The session is the single source of truth: a move made in another channel (the support widget)
moves the screen too, and a click the session does not follow is reported, never dropped.
How it works and what the choreos must offer: [docs/session-binding.md](docs/session-binding.md).

`session.onFrame(frame => …)` passes on every SSE frame, including the ones the service doesn't
handle (`inventory`, `tool_activity`, `tts_audio`, …). The full API is in the
[Agent Server docs](https://dev.api.agents.leanscope.ai/api/v1/docs).

## Open the app from LeanScope Classic

### As a Custom Agentic Session App

LeanScope classic installs an app as an **app resource** in a repository (entry choreo, session
arguments such as `sessionScope = account` for one session per user) and shows one tile per app
resource. A click launches the session on the agent server and opens the app's theme's `uiBaseUrl` with
the app's address: `?repo=<id>&app=<app ref>&choreo=<running choreo ref>&sessionToken=…`. The
contract for classic is in
[docs/apps-contract.md](docs/apps-contract.md), and hosting under one customer domain is in
[docs/hosting-apps.md](docs/hosting-apps.md).

What the app does with it (`AppAddress`, `LeanScopeLaunch` and `AppLauncher` of
`@leanscope/app-kit-angular`):

- It takes `sessionToken` out of the address bar before the first navigation. The token stays in
  this tab's sessionStorage, bound to `repo/app`, so a reload still works.
- It probes `GET …/config` of that session (repository, choreo, `app: { _guid, title }`). A token
  whose session is gone (`404`/`410`) is forgotten and the app is launched again.
- Without a token, the address launches the app for the signed-in user
  (`POST /api/v1/apps/<app ref>/launch`, `overrides.choreo` from `choreo=`); with
  `sessionScope = account` that resumes the user's own session. `resetSession=1` starts over.
- It follows the session's `choreo` events (the hub's tasks) and `theme` events, and reads the
  repository only through the session's routes. See [docs/apps-contract.md](docs/apps-contract.md).

Opened directly (without `LEANSCOPE_CHOREO_SCENARIO_GUID` and `LEANSCOPE_REPOSITORY_ID`), the app asks
for a login and then lists the app resources that open at its own address: those whose theme has it as
`uiBaseUrl` (agent server 0.224.0). Picking one opens `?repo=<id>&app=<_guid>`, which launches it. The
list asks every repository you reach, so it can take a while.

**To test locally**, install the app a second time as an app resource "… (dev)" whose own theme has
`uiBaseUrl = http://localhost:4201/`, then open that address. `/apps` lists the apps of every address;
nothing links there.

### With the token of a running session

The app then does not know its app resource, so the hub's views are missing. Prefer the list above.

`/?variant=token` (also `/connect`) takes the token, or the whole address, of a
session that is already running, and joins it. It asks for a login first. The token never gets onto
the app's address: it is kept in the tab's sessionStorage only. The page is `SessionConnectPage` of
`@leanscope/app-kit-angular/ui`.

An app resource with `variant = token` (agent server 0.220.0) starts with this page when it is
launched, and one with `variant = login` with the login, unless the user is signed in already.

### Through the `run-choreo` plugin

The agent server's `run-choreo` plugin can open this app instead of its own UI:

1. In LeanScope, set the theme's `uiBaseUrl` parameter to `http://localhost:4201/`.
2. Run `npm start`.
3. Run the choreo from LeanScope Classic.

The plugin creates the session itself and opens `http://localhost:4201/?sessionToken=<token>`.
The discussion page then
calls `session.attach(token)` instead of `start()` and opens the session's start gate, after the login
(`loginRequired`; none inside a host's iframe). Attaching needs no choreo guid: the session token
authorizes every session route.
The agent server must be the one in `environment.leanscope.agentServerUrl`; any other server
answers "does not know this session".

### The choreo's inputs land in the app

The session's chat (the choreo's director, e.g. "Thomas") shows in the agent server's support
widget: a small window over the app that can be collapsed, dragged and resized. It loads from
`environment.leanscope.agentUiUrl`; leave that empty for no widget. It wears the session's theme,
and while the session asks for an input, the parked widget (minimized, or with its quick message)
sits next to the place where it is answered. What the agent server still has to add for the widget
is in [docs/agent-server-widget-plan.md](docs/agent-server-widget-plan.md).

When the session asks for an input the app has a place for, the app highlights it.
The input is recognised by its key, the facet's `key` or the override on its relationship (see
`features/discussion/model/slots.ts`). Not by facet guid: one facet can back several inputs.

| Input (facet key) | Place in the app |
|---|---|
| Angebot (`brief`) | The question form (or the widget) |
| Skript (`document`) | Timeline › drop on the guide rows or the axis |
| Screener (`screener`) | Timeline › drop on a participant's track |
| Stimuli (`stimuli`) | Timeline › drop on the stimuli track |
| Moderatorin (`moderator`) | Timeline › ▾ on the moderator's head |
| Teilnehmende (`participants`) | Timeline › ▾ on "Teilnehmende", then "Übernehmen" |

A document dropped before the session asks for it is handed over as soon as it does. The widget
shows its own form for the same question; whichever answers first wins.

## Replay a choreo from the app

You don't need LeanScope Classic, or an app resource, to try a choreo. Add these two names to your
`.env` (local development only; `/` then always opens this choreo), and the red Play
button on the timeline ("Diskussion starten") creates the session itself:

- `LEANSCOPE_CHOREO_SCENARIO_GUID`: the choreo, e.g. a recorded group discussion
- `LEANSCOPE_REPOSITORY_ID`: the repository the choreo lives in. You must be signed in with an
  account that is a member of it; the session then runs on the agent server's own keys.

The participants are whoever speaks in the session. Names and portraits come from the session's
`actors` frame (`LeanScopeSessionService.actors()`), and the first speaker is the moderator.
Documents the session asks for are dropped on the timeline (or answered in the question form).

## Recordings from the repository

A recorded discussion does not need a `.vtt`: the recording switch in the middle of the top bar
(and ⋮ → **Aufzeichnung aus LeanScope öffnen …** on the timeline) lists the **released** recordings
and shows the one you pick (`?recording=<scenario guid>` in the URL); ✕ next to it closes it.

- **Which are released:** the published query with key `released-recordings`, run with `{}` through
  the session (`model/released-recordings.ts`). The server fills its variable from the choreo's
  🍱 Inventory (`availableSessions`); an empty answer means nothing is released yet. In the hub, the
  released recordings are the page's tiles until one is picked.
- **How one is read:** with five published queries, always through a session (reads are
  session-scoped): the one LeanScope launched the app with or, signed in, the entry choreo's
  session the app creates on load. First the steps and the scenario, then the steps' relationships
  and the speakers' personas, then the resources they name (`model/repository-recording.ts`).
- **How the app finds the queries:** no guid is a setting. The entry choreo links them (a query
  bundle counts), and the app looks them up in `GET {controllerUrl}/choreo/resources` by their
  **key**. ❓Repository Query declares a `key` parameter; each query sets its value on its `IS`
  edge to that type, like `targetRepository`. A `key` override on the bundle's `HAS` edge wins over
  it, and `customId` is the last fallback. Give the five queries these keys in every repository the
  app runs in (`RECORDING_QUERY_KEYS` in `model/recording-queries.ts`):

  | Key | Query |
  |---|---|
  | `recording-steps` | ❓Steps of a scenario |
  | `recording-scenario` | ❓Scenario with its resources |
  | `recording-relationships` | ❓Relationships by owner |
  | `recording-resources` | ❓Resources by guid |
  | `recording-personas` | ❓Personas by guid |

  A key that is missing makes the recording fail with a message that names it. Reading the key
  from the `IS` edge needs an agent server with the fixed `readChoreoLinkedResources` (see
  `docs/proposal-session-scoped-app-reads.md`).

| What the app shows | Where it comes from |
|---|---|
| The turns, in order | The scenario's steps along `activeSuccessorRef` (else the only successor) |
| Who speaks | `actorSymbolRef` (a persona guid); `title` is the name |
| When | `duration.time` is the turn's length; a turn starts where the turns before it end. Without a length it is estimated from the text |
| The moderator | The speaker whose Group Role `type` is `Moderator`, else the first speaker |
| Stimuli | A resource a step `HAS` or `REFERENCES` that owns a file, for as long as the steps have it; shown at its public `image_.fullSizePublicUrl` |
| The guide | The resource the scenario attaches that `IS` an `📋 Interview Guide` (markdown in its `description`) |
| A turn's guide question | The questions its step's topic resource (one it `HAS` or `REFERENCES` without a file) lists, narrowed down by the turn's words |

A recording whose steps have several starting points is damaged (e.g. written by an earlier
version of its source conversation): it shows an error instead of a guessed order. A `.vtt`
(drop, import, the bundled demos) still works as before.

## Playing and commenting a recording

- **Play** (▶): the app's own session speaks each turn in its persona's voice
  (`POST {controllerUrl}/speak`, `features/discussion/player/`). No second choreo is needed.
- **Comment:** in the hub, each phrase on the timeline has a 🗨 button. Its comments are read when
  it opens, and written and deleted through `…/steps/<step>/comments` on the session token
  (`state/comment.service.ts`). They are stored in the recording's repository.

The "Analyse" tab removed in 0.16.0 has not come back.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Dev server on http://localhost:4201 |
| `npm test -- --watch=false` | Unit tests (Vitest) |
| `npm run build` | Production build into `dist/` |
| `npm run check:token` | Asks LeanScope whether your coding agent's token is accepted, if you keep it in `.env` (`LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN`), and which repository it opens (never prints it) |
| `npm run publish:transcript -- <file.vtt> --public` | Uploads a recording's `.vtt` to the repository of that token as a **public** file and prints its URL (`--demo <name>` uses that demo's `.env`) |
| `npm run connect:claude` | Optional: stores your coding agent's token and LLM keys in the Agent Kit plugin in Claude Code, if you keep them in `.env` |
| `npm run update:plugin` | Pulls the newest Agent Kit plugin into every coding agent that has it: Claude Code, GitHub Copilot in VS Code, Cursor (Copilot CLI and Codex: prints the command). `-- --clients vscode` limits it to one |

## Login and deploy

The app holds no secret. Its user signs in with their LeanScope account
(`LeanScopeAuthService`, the route guard `authGuard`, the page under `src/app/features/login/`),
and the login is the Bearer of `POST /api/v1/sessions`. When LeanScope confirms that this user
reaches the session's repository, the agent server runs the session on its own LLM keys.
Someone who is not a member of the repository gets no session.

What is compiled into the JavaScript the browser loads (the settings in `.env.example`) is public by nature, so the app can be deployed as a static site.

- **Hosting:** `npm run build` puts the app into `dist/site`; any static host can serve it. What the
  host has to do is in [docs/hosting-apps.md](docs/hosting-apps.md). On a build server, set the names
  from the first part of `.env.example` as environment variables, never a token or an LLM key.
- Every signed-in member of the repository spends the agent server's keys, not their own.
- A URL with `?sessionToken=…` asks for a login too (`loginRequired` in `environment.ts`), except
  inside a host's iframe. A launch from LeanScope brings the login along. The agent server itself
  still accepts the token alone, so treat such a URL as a secret.

## Other coding agents

The plugin setup above is for Claude Code. For other clients, run the Agent Kit's setup script:

```sh
npx -y github:leanscope/leanscope-agent-kit --clients vscode        # GitHub Copilot in VS Code
npx -y github:leanscope/leanscope-agent-kit --clients copilot-cli
npx -y github:leanscope/leanscope-agent-kit --clients codex
npx -y github:leanscope/leanscope-agent-kit --clients cursor
```

To diagnose a connection: `npx -y github:leanscope/leanscope-agent-kit --check --clients <client>`.
Details are in the [Agent Kit README](https://github.com/leanscope/leanscope-agent-kit).

To update the plugin later, run `npm run update:plugin`. VS Code and Cursor don't update it on
their own.

## License

[MIT](LICENSE)
