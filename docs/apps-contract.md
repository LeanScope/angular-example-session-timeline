# Custom Agentic Session Apps: contract for LeanScope classic

A **Custom Agentic Session App** ("app") is a web app built on a LeanScope choreo, deployed on a
customer's own domain, for example `https://mindline.centigrade.de/group-discussion/`. LeanScope
classic installs an app as a resource in a repository, shows one tile per installed app on its
home screen, and opens the app with a running session. No login token ever goes into a URL.

This app implements the contract of **agent server 0.209.0**. The server's own description:
`leanscope-agent-server/docs/apps.md`, `docs/clean-app-urls.md`, `docs/recordings-app-hub-flow.md`
and `docs/step-comments.md`.

## 1. Install an app: an app resource

An app resource is a Resource with an `IS` relationship to the type resource
**"🧩 Custom Agentic Session App"** (`APP_TYPE_GUID` in the agent server). Like a worker plugin,
deleting the resource uninstalls the app.

| Parameter | Required | Meaning |
|---|---|---|
| `choreoScenarioGuid` | yes | The entry choreo. |
| `sessionScenarioGuid` | no | A fixed session to join or resume. |
| `sessionRepositoryId` | no | Where the session is recorded. Default: the app resource's repository. |
| `sessionScope` | no | `fresh` (default) or `account`: one session per user, resumed on every launch. |
| `sessionIdleTimeoutInMinutes` | no | Ends the session this long after the latest launch; the next launch resumes it. |
| `openIn` | no | `tab` (default) or `embedded`: how classic opens the app. |
| `supportMode` | no | `reactive`, `proactive` or `dev`: the server puts it on the address it opens the app at (`&supportMode=…`, §2). `off` or empty puts nothing there. |

The tile shows the resource's own `line` (title), `description` and image. An app is addressed by
its **ref**: its `customId` when it has one, else its `_guid`. A `name` parameter from before
0.199.0 is ignored.

Everything else stays where it already is. Do not copy it onto the app resource:

- **The app brings its theme** (agent server 0.208.0): a relationship from the app resource to a
  Theme (`REFERENCES`). In the app's session it is the theme of every choreo and step that has no
  theme of its own, the hub's tasks included. Its edge's overrides are the app's own: set the page
  there.
- **The page** is that theme's `uiBaseUrl` (e.g. `https://mindline.centigrade.de/group-discussion/`),
  used verbatim: no path is appended. A running choreo whose own theme states a `uiBaseUrl` opens
  there instead; one whose theme states none (empty or `none`) keeps the app's page. Without either
  the session opens in the agent server's own UI. A hub app leaves its choreos without a theme.
- **The theme** the page wears comes from the session (§5), never from the URL.
- **Session behaviour** (`autoStart`, `autoTransition`, …) is the app's Config (agent server
  0.209.0): a relationship from the app resource to a Config resource (`REFERENCES`). In the app's
  session it is the Config of every choreo without one of its own, the hub's tasks included; its
  edge's overrides are the app's own. A choreo that attaches its own Config keeps it. A hub app
  leaves its choreos without a Config.

## 2. The address

The server opens the app at its page, with the app's address as query parameters:

```
<uiBaseUrl>?repo=2449&app=<app ref>&choreo=<running choreo ref>&sessionToken=…
```

- `choreo` names the choreo the session runs (the entry, or the task it continued into). The app
  rewrites it with `history.replaceState` on every `choreo` event (§5); it never navigates.
- With hash routing the parameters sit before the `#`: the app reads `location.search`.
- **The token is no part of the address.** The app takes `sessionToken` off the address bar on
  arrival and keeps it in this tab's `sessionStorage`, bound to `repo/app`. A token is never
  reused for another app and never kept in `localStorage`: resuming is the server's job (§3).
- **Without a token the URL is the app's address**: opened by a signed-in user, it launches the
  app (§3); not signed in, it leads to the login and back.
- `resetSession=1` deletes the user's own session of the app before the launch (start over).
- `supportMode=off|reactive|proactive|dev` says how the agent server's support widget accompanies
  the session. It belongs to whoever opened the page, not to the session, so the app keeps it on
  every address it moves to (including the one a launch returns, which names none) and hands it to
  the widget under the same name (`…&supportMode=…`, with `hostSlots` for the fields the page
  answers itself):
  - `off` (also absent, or unknown): as for every enduser. No widget: the page answers the session's
    questions itself.
  - `reactive`: one widget for the whole session, whatever the page shows or answers, and it only
    answers the user.
  - `proactive`: the same, and it brings itself into play (quick messages; a guided tour later).
  - `dev`: like `proactive` for now; developer capabilities follow.

  Where it comes from: the page's own address wins (the app keeps it on the address a launch
  returns), else the app resource's `supportMode` (§1), which the server writes on the address it
  opens the app at, so a launch from LeanScope classic carries it; else `off`. The server never
  writes `off`. Since `off` is the same as absent, a page can't switch off an app resource's mode.

  The widget's behaviors per mode need agent server 0.206.0, the app resource parameter 0.207.0; an
  older widget ignores the parameter.

The one place that knows this scheme: `src/app/leanscope/app-address.ts`.

## 3. List, launch, reset

All three take the user's LeanScope login as Bearer.

| Call | Answer |
|---|---|
| `GET /api/v1/apps[?repositoryId=]` | `{ apps: [{ _guid, title, description, imageUrl, openIn, repositoryId, repositoryName }] }`. The `name` filter is retired (`400`). |
| `POST /api/v1/apps/:appRef/launch` `{ repositoryId, overrides?: { choreo } }` | `{ sessionToken, controllerUrl, url, openIn, joined }` |
| `DELETE /api/v1/apps/:appRef/session?repositoryId=` | `{ sessionScenarioGuid, deleted }` |

**Launch.** `appRef` comes straight from `app=`, so no lookup is needed. `overrides.choreo` (from
`choreo=`) enters a task the entry choreo offers; leave `overrides` out when the URL names none.
The app then leaves for `url` (`location.replace`), which brings the token back to attach. Classic
never builds the app URL itself.

| Error | Meaning |
|---|---|
| `404 unknown-app` | No app with that ref in the repository. |
| `400 not-offered-by-entry` | The entry choreo does not offer `overrides.choreo` as a task. |
| `409 ambiguous-ref` | Two of the app's choreos share that customId. |
| `422 api-keys-required` | A repository access token without `apiKeys`. |

**Resume.** With `sessionScope = account`, a login always gets the same session back: created on
the first launch, joined or resumed afterwards. A resumed session continues in its last task and
wins over `overrides.choreo`: the app shows what the `choreo` event says, never what the URL asked
for. The app does not branch on `joined`.

**Dead token.** A stored token can outlive its session. Before reusing one, the app probes
`GET {controllerUrl}/config`: `404` or `410` → forget the token and launch again; anything else
counts as live.

**Reset** errors: `409 not-account-scoped`, `403 no-account-session`, `502 reset-incomplete`.

**Why no login token travels.** Only the session token is in the URL, and only until the page
reads it. The session is the capability: every read and every comment runs on that token.

## 4. What the app does with the session token

| Call | What for |
|---|---|
| `GET {controllerUrl}/config` | Repository, entry choreo, and `app: { _guid, title }` after an app launch |
| `GET {controllerUrl}/events` | SSE: `step`, `gate`, `choreo`, `theme`, `session_ending`, … |
| `GET {controllerUrl}/theme` | The theme the session is bound to, read once on attach |
| `GET {controllerUrl}/choreo/resources` | What this session may read: `{ guid, name, key, types }` |
| `POST {controllerUrl}/queries/{queryResourceGuid}` | Runs a **published** Query resource that the choreo links (a query bundle counts). Body `{ variables }` and nothing else |
| `POST` / `DELETE {controllerUrl}/speak` | Speaks a step of a recording in its persona's voice, in any session state |
| `GET` / `POST {controllerUrl}/steps/:stepGuid/comments`, `DELETE …/comments/:commentGuid` | Comments on a step of a recording (§6) |
| `GET {controllerUrl}/recordings/:scenarioGuid/comments` | The comments on every step of a recording (§6) |

Anything the choreo does not link answers 403 `resource-not-linked`; an ended session answers 404.
Stimulus images need no route: a resource's `image_.fullSizePublicUrl` is public. The app does not
use `POST {controllerUrl}/handoff`: a hub enters its tasks inside the one session (§5).

**Reads are session-scoped.** The app reads the repository only through these routes, never with
the login. Signed in (no session launched), it creates the entry choreo's session on load and reads
through that one (`LeanScopeLaunch.adopt()`). It finds the queries it runs by their `key` in
`GET {controllerUrl}/choreo/resources` (the `key` parameter ❓Repository Query declares, set on each
query's `IS` edge), so no query guid is a build setting. Keys and queries: "Recordings from the
repository" in `README.md`. Why the Bearer read route `/api/v1/queries/<guid>?repositoryId=` is not
for apps: [proposal-session-scoped-app-reads.md](proposal-session-scoped-app-reads.md).

**Released recordings** come from the published query with key `released-recordings`, run with
`{}`: the server sets its variable from the choreo's 🍱 Inventory. Not from the `inventory` event.

## 5. A hub: one session, several tasks

A hub choreo asks "what do you want to do?" and enters each task (an epic) inside the same
session: same token, same event stream.

- **`choreo` event** `{ stack: [{ scenarioGuid, scenarioCustomId?, … }] }`: root first, the
  running choreo last, the whole stack every time, replayed on connect. The app derives its view
  from the last frame (`features/discussion/state/hub-view.ts`) and writes `choreo=`.
- **Switching = answering the hub.** The hub's pending question offers its tasks as `oneOf[]`
  `{ const, title, description, disabled }`, read from the schema every time. A `disabled` option
  is never submitted. Leaving a task answers its `back` facet. A switch takes 4–6 s, so the app
  shows the target at once and reconciles on the next `choreo` event.
- **Every question a task asks carries `back`**, its first one too: as its `back` facet, or as
  the option of the task's own choice whose form is that facet (🔎 Aufnahme befragen: "Frage
  stellen" or "Zurück zur Übersicht"). A task that asks without it cannot be left until the user answers, and
  the app can only report that the session did not follow.
- **The session is the truth, the screen may run ahead only visibly.** A control that implies a
  task (a tab, ▶, a recording tile, "×") names one destination (`HubViewState.enter` /
  `pickVia`); the last one asked for wins. The app walks the session there, one answer per
  question it asks, and waits while the session works. Meanwhile the control points to the
  destination, the status says "Wechselt …" and what would answer the session there is disabled.
  If the session asks something that leads nowhere (5 s), or refuses an answer, the screen is
  back where the session is and a banner says so, with "Nochmal versuchen". `choreo=` is never
  written from the screen. A move made elsewhere (the support widget) moves the tab too.
- **`theme` event**: the page wears the session's theme (`BrandService`); the support widget
  reads its theme from the session as well.

## 6. Comments

`POST {controllerUrl}/steps/:stepGuid/comments` `{ "text": "…" }` (1–4000 characters) answers
`201 { guid, stepGuid, text, status, createdAt }`; `GET` lists them oldest first; `DELETE
…/comments/:commentGuid` answers `204`. They are stored in the recording's repository as one
`step —REFERENCES→ 🗒️ Comment` relationship per comment.

`GET {controllerUrl}/recordings/:scenarioGuid/comments` answers `200 { comments }`: the comments
on every step of one recording in a single read, oldest first, each naming its `stepGuid` (agent
server 0.203.0). The app reads them when it shows a recording, for its comments row.

| Error | The app says |
|---|---|
| `403 no-write-credential` | "Melde dich an, um zu kommentieren." |
| `422 not-a-recording` | The phrase belongs to no recording. |
| `404 step-not-found` / `comment-not-found` | The phrase is gone / the comment is dropped from the list. |
| anything else | Status and the server's message, inline. |

## 7. Frames

The app sends `Content-Security-Policy: frame-ancestors 'self' https://*.leanscope.ai`. Tell the
app's team when classic is served from another origin.

## 8. Without classic

The same app works on its own: its page asks the user to sign in with their LeanScope account.
`/apps` lists every app resource the login reaches (`GET /api/v1/apps`) and opens the one picked
at `?repo=<id>&app=<_guid>`, which launches it. An address with `repo` and `app` opens one
directly after login.
