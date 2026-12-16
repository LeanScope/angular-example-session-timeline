# Custom Agentic Session Apps: contract for LeanScope classic

A **Custom Agentic Session App** ("app") is a web app built on a LeanScope choreo, deployed on a
customer's own domain, for example `https://mindline.centigrade.de/group-discussion/`. LeanScope
classic installs an app as a resource in a repository, shows one tile per installed app on its
home screen, and opens the app with a running session. No login token ever goes into a URL.

The agent server implements the routes below (task: `tasks/todo-custom-agentic-session-apps.md`
in leanscope-agent-server). This repository is the first app built on them.

## 1. Install an app: an app resource

An app resource is a Resource with an `IS` relationship to the type resource
**"🧩 Custom Agentic Session App"** (`APP_TYPE_GUID` in the agent server). Like a worker plugin,
deleting the resource uninstalls the app.

| Parameter | Required | Meaning |
|---|---|---|
| `name` | yes | The app, e.g. `group-discussion`: the first segment of its URL path. Lowercase letters, digits, dashes. |
| `choreoScenarioGuid` | yes | The entry choreo. |
| `sessionScenarioGuid` | no | A fixed session to join or resume, so the app keeps its history between launches. |
| `sessionRepositoryId` | no | The repository of that session. Default: the app resource's repository. |
| `initialInput.<facetKey>` | no | One value per input of the entry choreo (its root facets, by field key). |
| `openIn` | no | `tab` (default) or `embedded`: how classic opens the app. |

The tile shows the resource's own `line` (title), `description` and image.

Everything else stays where it already is. Do not copy it onto the app resource:

- **The URL** is the entry choreo's Theme parameter `uiBaseUrl` (e.g.
  `https://mindline.centigrade.de/`). The agent server adds `<name>/<repositoryId>/<_guid>`. A
  choreo without a theme opens in the agent server's own UI.
- **Session behaviour** (`autoStart`, …) is the entry choreo's Config resource.

Two app resources may name the same choreo with different parameters, e.g. two fixed sessions of
one group discussion. Each is its own tile.

## 2. List the apps: `GET /api/v1/apps`

```
GET https://<agent server>/api/v1/apps?repositoryId=2449
Authorization: Bearer <the user's LeanScope login>
```

Query parameters, both optional:
- `repositoryId`: one repository. Without it, every repository the login reaches.
- `name`: only apps of this name. A deployed app uses this to find its own resources.

```json
{
  "apps": [
    {
      "_guid": "6f1c…",
      "name": "group-discussion",
      "title": "Gruppendiskussion Stadtwerke",
      "description": "…",
      "imageUrl": "https://…",
      "openIn": "tab",
      "repositoryId": 2449,
      "repositoryName": "Mindline Stadtwerke"
    }
  ]
}
```

`_guid` is the app resource's `_guid`. The session parameters are not listed.

## 3. Open an app: `POST /api/v1/apps/<_guid>/launch`

```
POST https://<agent server>/api/v1/apps/6f1c…/launch
Authorization: Bearer <the user's LeanScope login>
Content-Type: application/json

{ "repositoryId": 2449 }
```

The agent server reads the app resource, starts (or joins) its session on its own LLM keys, and
answers:

```json
{
  "sessionToken": "…",
  "controllerUrl": "https://<agent server>/api/v1/sessions/…",
  "url": "https://<agent server>/api/v1/sessions/…/launch",
  "openIn": "tab",
  "joined": false
}
```

Open `url` in a new tab (`openIn: tab`) or in an iframe (`openIn: embedded`). It is the agent
server's launch page: it forwards to
`<uiBaseUrl><name>/<repositoryId>/<_guid>?sessionToken=…&theme=…&themeMode=follow`, or to the
agent server's own UI when the app does not answer. Classic never builds the app URL itself.

The optional `overrides` can only change `sessionScenarioGuid` and `initialInput`:
`{ "repositoryId": 2449, "overrides": { "initialInput": { "topic": "Tarife" } } }`.

**Why no login token travels.** Only the session token is in the URL. The session is the
capability: every read and every sibling session runs on that token. The app removes the token
from the address bar as soon as it loads.

### What the app does with the session token

Agent server 0.191.0 on (contract: `leanscope-agent-server/docs/apps.md`):

| Call | What for |
|---|---|
| `GET {controllerUrl}/config` | Repository, entry choreo, and `app: { _guid, name }` after an app launch |
| `GET {controllerUrl}/events` | The first `inventory` event (replayed to late subscribers) carries what the choreo's 🍱 Inventory keeps, e.g. the released recordings (`availableSessions`) |
| `GET {controllerUrl}/choreo/resources` | What this session may read: `{ guid, name, key, types }` |
| `POST {controllerUrl}/queries/{queryResourceGuid}` | Runs a **published** Query resource that the choreo links (a query bundle counts). Body `{ variables }` and nothing else: no document, no `repositoryId`. The Query decides which repository it reads |
| `POST {controllerUrl}/handoff` | A sibling session `{ targetScenarioGuid, initialStateId?, sessionScenarioGuid?, initialInput? }`: same repository, credential and API keys. Without `initialStateId` it starts at the target's entry step |

Anything the choreo does not link answers 403 `resource-not-linked`; an ended session answers 404.
Stimulus images need no route: a resource's `image_.fullSizePublicUrl` is public.

**Reads are session-scoped.** The app reads the repository only through these routes, never with
the login. Signed in (no session launched), it creates the entry choreo's session on load and reads
through that one (`LeanScopeLaunch.adopt()`). It finds the queries it runs by their `key` in
`GET {controllerUrl}/choreo/resources` (the `key` parameter ❓Repository Query declares, set on each
query's `IS` edge), so no query guid is a build setting: one build runs in every repository whose entry choreo links queries
with these keys. Keys and queries: "Recordings from the repository" in `README.md`. There is no
choreo-scoped listing route (e.g. `/api/v1/choreos/<guid>/resources`), and an app must not ask for
one: the session path is the only way to a choreo's resources. Why the Bearer
read route `/api/v1/queries/<guid>?repositoryId=` is not for apps:
[proposal-session-scoped-app-reads.md](proposal-session-scoped-app-reads.md).

## 4. Frames

The app sends `Content-Security-Policy: frame-ancestors 'self' https://*.leanscope.ai`. Tell the
app's team when classic is served from another origin.

## 5. Without classic

The same app works on its own: `https://mindline.centigrade.de/group-discussion/` asks the user to
sign in with their LeanScope account, then lists the app resources named `group-discussion` in all
repositories they reach (`GET /api/v1/apps?name=group-discussion`), and launches the one picked
(`POST …/launch`). `…/group-discussion/<repositoryId>/<_guid>` opens one directly after login.
