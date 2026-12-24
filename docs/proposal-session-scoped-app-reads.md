# Proposal: apps read only through their session

For the LeanScope Agent Server team. From the group-discussion app (Custom Agentic Session App),
as of agent server 0.191.0.

## In short

A Custom Agentic Session App is session-scoped, as its name says. It should read the repository
only through its session's routes, and find what it reads there by key. We ask the agent server to:

1. **Take the fix that reads a `key` from the `IS` edge** (`readChoreoLinkedResources`, ready on
   `dev`, not committed). Without it, keys set the usual LeanScope way are not found.
2. **Keep the session path as the only way to a choreo's resources.** No choreo-scoped listing
   route (such as `/api/v1/choreos/<guid>/resources` with a Bearer): an app reaches a choreo's
   resources only through `GET {controllerUrl}/choreo/resources`.
3. **Not document the Bearer read route for apps.** `POST /api/v1/queries/<guid>?repositoryId=`
   should be left out of `docs/apps.md`, marked as not meant for apps in the OpenAPI spec, and
   dropped once no app uses it.
4. **Optional, for the handoff work:** give linked Scenarios a `key` as well.

The group-discussion app already works this way (app 0.16.0). Only item 1 is needed for it to find
its queries in repository 2449; the others make the contract say what apps should do.

## Why

Before this change, the app pinned nine guids per deployment in `.env`: five recording queries, one
study query and three side choreos (player, analysis, ingest). They depend on the repository, so
every deployment needed its own values. With app resources that one build runs in many repositories,
that doesn't work any more.

The server already has what an app needs instead:

- `GET {controllerUrl}/choreo/resources` lists what the session may read, including the members of
  a query bundle (`readChoreoLinkedResources`), each with a `key`. The key comes from the link's
  `key` override, else the resource's `key` parameter, else its `customId`.
- `POST {controllerUrl}/queries/<guid>` runs a linked query on the session token.

Until now, two things kept the app from finding its queries through the session:

- **The queries had no key.** ❓Repository Query now declares a `key` parameter (repository 2449),
  and each query sets its value on its `IS` edge, e.g. `recording-steps`, next to its
  `targetRepository = session`.
- **Signed in, there was no session to ask.** The app read with the login over the Bearer route,
  which has no listing. Now the app adopts the entry choreo's session it already creates on page
  load (`POST /api/v1/sessions` or `POST /api/v1/apps/<guid>/launch`), and reads through that.

With both in place, the Bearer read route is no longer needed for apps. Keeping it as a
first-class route works against the design:

- It reads **by repository**, not by session. So an app can run any published query of any
  repository the user reaches, not only the ones its choreo links. The session routes limit
  reads to what the author linked (`403 resource-not-linked`).
- It has **no listing**, so an app that uses it has to pin guids again.
- It is **deprecated already** on the server, but `docs/apps.md` doesn't say apps should avoid it.

## What we ask for

### 1. Read the `key` from the `IS` edge

LeanScope's convention for a typed resource: the type declares the parameter, and an instance sets
its value as an override on its `IS` edge (the 🧩 Facet's `key` works this way). `keyOf()` in
`src/shared/graphql/choreo-linked-resources.ts` did not follow it. It passed no type
(`typeNodes: []`) and only the attaching edge as a binding, so a value on the `IS` edge was dropped
with an "override addressing no declared parameter" warning, and `key` came back empty.

The fix (on `dev`, uncommitted, for your review):

- `LinkedTypeNames` also reads the types' `parameters`, for every type (not only unknown kinds).
- `keyOf()` resolves `key` with the types as declarations and `[...isEdges, attachment]` as
  bindings. The attaching edge (a bundle's `HAS`, or the choreo's link) is the more specific one and
  wins. Then the resource's own `key` value, then `customId`, as before.
- Keys are computed after the walk, once the types are known. This costs one more GraphQL read per
  listing when only known kinds occur; listings are cached for 60 s per choreo.
- Three new cases in `tests/unit/choreo-linked-resources.test.ts`. The full suite passes (4179
  tests).

### 2. The session path is the only way to a choreo's resources

`GET {controllerUrl}/choreo/resources` stays the one route that lists what a choreo links. Please
don't add a choreo-scoped one (`/api/v1/choreos/<guid>/resources` or similar). A choreo's resources
are what its *sessions* may read; listing them outside a session would make a login act like a
session again, which is what item 3 removes. An app that is signed in starts (or launches) its
entry session first and lists through it.

### 3. Take the Bearer read route out of the apps contract

- `docs/apps.md`: an app reads only through `{controllerUrl}/…`. Signed in, it first creates (or
  launches) its entry session, then reads through it.
- OpenAPI: mark `POST /api/v1/queries/{guid}` as deprecated and not meant for apps, and point to
  the session route.
- Remove the route once no client uses it. The group-discussion app stopped calling it in 0.16.0.

### 4. Document finding resources by key

- In `docs/apps.md`, list `GET {controllerUrl}/choreo/resources` as the way to find a linked
  resource, with the rule that sets `key`: the `key` parameter the type declares, as the attaching
  edge overrides it, else as the `IS` edge sets it, else the own `key` value, else `customId`.
- Keys should be unique within one choreo's linked resources. If two resources share a key, the
  app takes the first one; a warning in the server log would help authors notice.
- `Cache-Control: private, max-age=60` is fine. The app also caches the listing for each session.

### 5. Optional: keys for linked Scenarios

`readChoreoLinkedResources` sets `key: ''` for Scenarios. Player and analysis will come back as
handoff sessions (`POST {controllerUrl}/handoff { targetScenarioGuid }`). For the app to find their
choreos without a guid in `.env`, a linked Scenario would need a key too: its `customId`, or a
`key` override on the link. That would be a small change in `choreo-linked-resources.ts`
(`TARGETS_QUERY` would also read `scenarios { _guid title customId }`).

## The app side, for reference

- `RepositoryResourcesService` (`@leanscope/app-kit-angular`): `linked()`, `guidsOf(keys)` and `run()`, all
  through `LeanScopeLaunch.session()`. There is no login path any more.
- `LeanScopeLaunch.adopt(controllerUrl)`: the entry session the app created itself when the user
  is signed in.
- Recording queries by key: `recording-steps`, `recording-scenario`, `recording-relationships`,
  `recording-resources`, `recording-personas` (`features/discussion/model/recording-queries.ts`).
