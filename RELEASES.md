# Release notes

## 0.32.2 — 2026-12-30

- **Safari shows the turns' text in the timeline**, on the iPhone as on the Mac. It was transparent there.
- **The page no longer moves when dragged past its edge**, on a phone or with a trackpad.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.16.

## 0.32.1 — 2026-12-30

- **The session countdown no longer stops at 0:00 while the session runs.** Launching the app again restarts
  the session's clock, and the countdown follows it. That needs agent server 0.226.0; with an older one the
  countdown disappears at 0:00 when the session goes on.
- **The app notices when it missed the session's end**, e.g. while the device slept, and says that it is over.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.15.

## 0.32.0 — 2026-12-30

- **Zooming the timeline keeps the cursor line in place**, with the − and + buttons as well as by
  pinching or Ctrl + wheel. It used to drift, even out of the window. With − and +, a cursor out of
  sight comes to the middle.
- **No jump when the Steckbrief is hidden**: its border stuck out of the window by a pixel and brought up
  the page's scrollbars.
- **"Fragen" speaks of the "Diskussion"**, no longer of the "Aufnahme".
- **The comments of a phrase show the speaker's portrait** beside the name.
- **"Zum nächsten Kommentar" shows each comment with its author's picture** instead of a bullet point.
- With `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.14: the account is the right-most item of the top bar, smaller and on white;
  the session light's QR code shows again; a sideways swipe no longer leaves the app.

## 0.31.0 — 2026-12-29

- **A comment shows who wrote it**: the author's picture (their Gravatar, or else the initials) stands
  before the date, and a click on it writes them an e-mail. It needs agent server 0.225.0; with an older
  one comments stay without an author, as do all comments written before.
- Whoever comments without a LeanScope login (inside a host's iframe) is not named.
- When the login ran out, the app says so and keeps the text, instead of storing it without a name.
- **Privacy:** everyone who can open the session sees the authors' e-mail addresses, and the browser
  sends a SHA-256 hash of each to gravatar.com.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.13.

## 0.30.2 — 2026-12-29

- **Steckbrief: "Merkmale" comes before "Profil"**, so the short facts are visible without scrolling
  past a long profile.

## 0.30.1 — 2026-12-29

- **The list of apps moves while it is read**: the brand's busy line, as in the chat, stands before the
  text (`@leanscope/app-kit-angular` 1.0.0-rc.12).

## 0.30.0 — 2026-12-29

- **Opened directly, the app lists the apps that open at its own address** after the login, and starts the
  one picked. For local testing, give an app resource of its own the theme setting
  `uiBaseUrl = http://localhost:4201/`. The pasted session token
  did not bring the app's address, so the hub's views were missing.
- Needs agent server 0.224.0. With an older one no app matches, and "Alle Apps zeigen" lists every app.
- The list is the kit's `AppsPage`; `/apps` uses it for the apps of every address.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.11.

## 0.29.0 — 2026-12-29

- **Opened directly, the app asks for the token of a running session** after the login. It used to list
  every app of every repository the user reaches. Opening it from LeanScope is unchanged. The list is
  still at `/apps` for local development, but nothing links there.
- **"Home" and the logo stay in the open session**: they lead to the discussion and close a recording.
- An app that cannot start offers "Mit laufender Session verbinden" (was "Zu den Apps").
- **`/setup` asks only for the login's two values.** Starting a choreo named in `.env` still says when
  the choreo or the repository is missing.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.10.

## 0.28.1 — 2026-12-29

- **`.env.example` lists only what the app needs**: the login's URL and anon key, and optionally the
  brand and another agent server. Gone are the choreo guid and the repository id (the session names
  both), and the token and LLM keys of the coding agent (the app never read them).
- An existing `.env` keeps working. For local development it may still name a choreo and a
  repository, and `npm run connect:claude` still reads the token and keys from it.

## 0.28.0 — 2026-12-29

One frame for this app and the data dashboard; it comes from the App Kit.

- **The top bar** shows the session's light without a text (its meaning is in the hover tip, above the
  time left and a QR code for the phone), the user's picture with "Abmelden", and the LeanScope logo,
  which links to leanscope.ai. The picture is the user's Gravatar, or else the initials.
- **A login is always needed**, also with the token of a running session: pasted at `/?variant=token`,
  scanned as a QR code, or on the address. The session then opens right away. Only inside a host's
  iframe is the token still enough.
- **Launched from LeanScope, the app takes the login along** (agent server 0.222.0): no second login.
  It lasts about an hour. The session goes on after that; opening another app then asks for a login.
- **The tabs are "Diskussion" and "Fragen"** (was "Analyse"). They keep their place in every view, and
  no longer appear and vanish while the session starts.
- **The question sidebar stays in both tabs**, and has a search. A search filters the list only, not
  the timeline.
- Deleting a comment asks in its own place. The question field has a round send button.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.9.

## 0.27.0 — 2026-12-28

- **`/?variant=token` opens the page that joins a running session**, `/?variant=login` the login
  (unless the user is signed in already). An app resource in LeanScope can set `variant` (agent
  server 0.220.0): its tile then starts with that page, not with the session of the launch.
- The links to that page lead to `/?variant=token`, so reloading it works on a web host that serves
  only `/`. `/connect` still works.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.8.

## 0.26.1 — 2026-12-28

- **Nothing here is made for Netlify any more.** `netlify.toml` is gone, and so is `APP_BASE_PATH`
  (building for a path on a shared domain). The build still puts the app into `dist/site`, for any
  static host; `docs/hosting-apps.md` says what the host has to do.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.7.

## 0.26.0 — 2026-12-28

- **Connect to a running session at `/connect`.** A masked field takes the token, or the whole
  address, of a session that is already running; no login is needed. The token never gets onto the
  app's address. The login page, `/apps` and the notice about a missing setup link to it.
- The links to the Wahlplakate demo are gone from the login page and that notice. The demo itself
  stays: `?demo=wahlplakate` and `npm run demo:wahlplakate`.
- `?sessionToken=…` works as before.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.6.

## 0.25.5 — 2026-12-25

- **The Analyse tab's answer and thinking cards come from the library.** `ls-chat-answer-card`
  and `ls-chat-thinking-card` (`@leanscope/app-kit-angular/chat`, 1.0.0-rc.5) replace the
  markup and styles this app shared with the data dashboard, and the seconds counter while an
  answer is worked on. The cards look as before; screen readers no longer hear the seconds tick.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.5.

## 0.25.4 — 2026-12-25

- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.4. The
  library's question field can now show what a question refers to and take a drop; the Analyse
  tab uses neither, so nothing changes here.

## 0.25.3 — 2026-12-25

- **The Analyse tab's chat parts come from the library.** The question field, the example cards,
  their drawer and the loading line were copies this app shared with the data dashboard. They are
  now `ls-chat-composer`, `ls-chat-examples` and `ls-chat-examples-drawer`
  (`@leanscope/app-kit-angular/chat`) and `ds-loading-line` (`…/design-system`). Nothing
  changes on the screen.
- The app installs `@leanscope/app-kit-angular` and `@leanscope/app-kit-utils` 1.0.0-rc.3.

## 0.25.2 — 2026-12-25

- **The build scripts come from a package.** The copies in `scripts/` (`run-ng`, `sync-env`,
  `check-brand`, `check-token`, `update-plugin`) are gone; the app installs
  `@leanscope/app-kit-utils` and its npm scripts call the commands `leanscope-ng`,
  `leanscope-env`, `leanscope-check-brand`, `leanscope-check-token` and
  `leanscope-update-plugin`. `npm start`, `npm run build`, `npm test` and
  `npm run connect:claude` work as before. To see which names `.env` sets, run
  `npx leanscope-env` (names only, never values).
  `scripts/publish-transcript.mjs` stays here and reads the settings through
  `@leanscope/app-kit-utils/env`.
- The app installs `@leanscope/app-kit-angular` 1.0.0-rc.2 (no change in the library itself).

## 0.25.1 — 2026-12-24

- **The Mindline brand pack is no longer in this repository.** A customer's brand kit lives with
  the customer's deployment and is laid over the app there (`public/brands/<id>/`, ignored by
  git here). The packs of this repository are `default` and `centigrade`. A build with
  `APP_BRAND=mindline` that has no such pack falls back to `default`.
- The app installs `@leanscope/app-kit-angular` 1.0.0-rc.1. One change shows: a session whose
  event stream closes without the server announcing the end now ends as `connection-closed`
  instead of `terminal`.

## 0.25.0 — 2026-12-24

- **The app runs on the library `@leanscope/app-kit-angular`** (1.0.0-rc.0, from
  [leanscope-app-kit](https://github.com/LeanScope/leanscope-app-kit)). Its own
  copies in `src/app/leanscope/` and `src/app/design-system/` are gone: the session service, the
  login, the launch, the session binding, the generic UI and the design system with its tokens
  now come from the package, the same one the quickstart and other apps install. Until it is on
  npm, `package.json` installs it from the file of its GitHub release.
- The unit tests of that code moved with it (162 of them); the app keeps the tests of its
  features (204).
- The brand check (`npm run check:brand`) now covers `src/app/features/` only; the tokens are the
  package's.

## 0.24.0 — 2026-12-24

The app gets ready to live in a repository of several apps, each on its own subdomain.

- **One subdomain per app.** `npm run build` now builds for `/` and lays the app out in
  `dist/site`. The path layout (`/<name>/`, several apps behind one proxying domain) is still
  there, behind the new setting `APP_BASE_PATH`. `APP_NAME` no longer decides the path; it is
  only the name of the app resources the app runs. `netlify.toml` sets
  `APP_BASE_PATH = "group-discussion"`, so the site deployed today does not move.
  `docs/hosting-apps.md` is rewritten for subdomains (SPA fallback, frame header, login redirect
  URLs, S3 + CloudFront next to Netlify).
- **Its own dev port: 4201** (`angular.json`), so it runs next to the quickstart template (4200)
  and the data dashboard (4202). A theme whose `uiBaseUrl` says `http://localhost:4200/` has to
  be changed.
- **Its own name.** The package and the Angular project are called
  `angular-example-session-timeline` instead of `leanscope-agent-kit-angular-quickstart`; the
  build output is `dist/angular-example-session-timeline/`.
- **Brand packs from outside.** `.gitignore` ignores every folder under `public/brands/` but
  `default` and `centigrade`, so a customer's brand kit can be linked in from its own repository
  without showing up as a change here. The `mindline` pack stays until that repository holds it.

## 0.23.6 — 2026-12-23

- Fix: "Zum nächsten Kommentar" skipped a comment at the cursor, so a comment at 0:00 could not
  be reached with the cursor at the start. A commented phrase that starts at the cursor now counts
  as the next one, unless the button just landed on it.

## 0.23.5 — 2026-12-23

- Fix: the Analyse tab's card could keep saying "Die Aufnahme wird gelesen …" while the support
  widget already showed the answer. The card looked for the answer from the step count at the
  moment the question went in. When the session had just moved into the analysis, the server
  took the abandoned prompt out of the record only after that (its `DELETE` frame came late).
  Every later step then moved up one place, and the answer sat just before where the card looked.
  The card now remembers which steps were there (by guid) instead of how many, so a step leaving
  the record no longer hides the answer (`answerAfter`, `AnalysisState`).

## 0.23.4 — 2026-12-23

Aligned with agent server 0.216.0.

- Fix: a file the session kept is offered again instead of being dropped. Since agent server
  0.215.0 a step whose Inventory slot says `default = {{keptInput}}` is asked in every run,
  pre-filled with the kept file's URL (the deck upload in repository 2449). The generic form
  (`ls-pending-step-form`) emptied every file field, so the kept file could not be kept and a
  required field blocked sending. It now starts with the kept file, shows its name
  ("Kept: praesentation.pptx"), and sends the URL unchanged unless another file is picked.
- `fileNameFromUrl` (`answer-fields.ts`) reads a stored file's name from its URL, by the
  server's `<id>-<name>` rule. A file kept before 0.215.0 shows its id.
- Checked, no change needed: forms pre-filled from an authored facet `default` (0.215.0) arrive
  as `prefill`, which the app already reads. A need's form now belongs to the need (authoring
  convention of 2026-12-23) and arrives as the option's `inputSchema`, answered as `needInput`,
  which the session binding already handles (0.23.3). The app only ever submits JSON objects, so
  the `400 not-a-json-object` refusal (0.214.0) never applies. The removed facet keyword
  `askAgain` was never read by the app.

## 0.23.3 — 2026-12-22

- Fix: the Analyse tab could stay on "Aufnahme durchsuchen …" while the session had already
  answered. A question sent with the form of the task's option ("Frage stellen") was sent a
  second time when the task then asked for its next question, and the tab waited for the answer
  to that copy. The session binding now resends a value only when it went along with an option
  that names no form (agent servers older than 0.211.0).

## 0.23.2 — 2026-12-22

- Fix: the Analyse tab's thinking card showed raw tool names ("query_graphql …"). It now says
  what happens in German ("Aufnahme durchsuchen", "Datenstruktur prüfen", …). A tool that is
  not known shows its own title if it has one, else "Die Aufnahme wird gelesen"
  (`activityLabel`).
- Fix: the Analyse tab now follows the latest turn. A new question and then its answer scroll to
  their top, so a long answer reads from its beginning. A history opened with the tab or after a
  reload lands at its end.

## 0.23.1 — 2026-12-22

- Fix: the header LED said "Demo" in the hub as soon as a recording was on the page, though a
  live session runs behind it. "Demo" now only means a recording that no live session
  stands behind (a file demo, an imported file, `?recording=`). In the hub, and in a session
  LeanScope launched, the LED shows what the session does ("Arbeitet …", "Bereit", "Fehler"),
  with the recording on the page or not (`statusStateOf`).

## 0.23.0 — 2026-12-22

The "Analyse" tab now works like the "Fragen" tab of the mindline data dashboard.

- Layout: one centred reading column. A welcome screen ("Was möchtest du über die Aufnahme
  herausfinden?") shows while nothing is asked, with example questions. Each answer is a card.
  While the session works on a question, a card shows what it is doing and the seconds that have
  passed. The field sits at the bottom: one line that grows, the characters left, a send button.
- "Verlauf leeren" hides the answers shown, and "Verlauf wiederherstellen" brings them back until
  the next answer comes. The session is not touched. The hidden answers are
  kept per session in localStorage.
- The history is read from the session's steps (`analysisExchanges`), not kept on the page: every
  window shows the same answers, a reload keeps them, and going back to a recording shows its
  questions again.
- "Beispielfragen": the example questions are the `examples` of the field the task asks for
  (JSON Schema, a parameter of the 🧩 Facet type from agent server 0.213.0). Set them on the
  question step's Message facet. Without them the welcome shows no cards.

## 0.22.2 — 2026-12-22

- The agent server renamed the header that names the question an answer is for, before its
  release: `X-Submission-Step` (was `X-Expect-Step`). The app sends the new name, and the option
  of `submit()` follows it: `submit(answer, { submissionStep })` (was `expectStep`). Same value,
  same 409 `step-changed` refusal.
- Fix: a question could not be asked in the "Analyse" tab ("Fragen" stayed disabled), and the tab
  could not be left by answering. The analysis asks "Frage stellen" or "Zurück zur Übersicht" as
  a choice whose options carried no form; 0.22.0 assumed they did. Agent server 0.211.0 now
  sends each option's form (its need's facet), and the binding reads that. For older servers a
  slot (`legacyTitle`) and the binding (`leaveLegacyTitle`) may state how those options are
  titled; deprecated from the start.
- The task's invitation ("Stell gerne eine Frage …") is no longer taken for the answer when the
  question goes in in two steps (`SlotBinding.handing`).
- Fix: the "Analyse" tab kept showing "Die Aufnahme wird gelesen …" although the session had
  answered. The session lists the question it waits on as a human step, also the one it asks
  after the answer, and the tab took that for a newer hand-in and looked for the answer behind
  it. An answer is now the first thing the session says after the question went in, up to the
  next question.
- An address opens the choreo it names, also when the session is resumed elsewhere: pasting
  `…&choreo=main` while the session runs the analysis used to snap back to the analysis. The
  session service keeps what the address asked (`addressChoreo`), and the session binding moves
  the session there once, as for a click.

## 0.22.1 — 2026-12-22

Aligned with the move route as agent server 0.211.0 builds it.

- An answer the server refuses because another question is pending by now (409 `step-changed`)
  is no failure any more: `submit()` reads what the session asks now and reports no error, and
  the binding goes on from there instead of showing "did not follow".
- A way the hub shows as closed is reported at once, without asking the server to move: the
  0.211.0 route gives no reason, the session would only come back to the hub's question.
- Docs: the move route takes the request and says nothing else (`202`); the `choreo` event tells.

## 0.22.0 — 2026-12-22

**One session binding for every app.**

- New in the generic part of the template (`src/app/leanscope/binding/`):
  `LeanScopeSessionBinding`, declared per app with `provideSessionBinding({ areas, slots })`. An
  **area** of the screen stands for a choreo, a **slot** for a field key. The session is the
  single source of truth: the screen shows `screenArea()` and `slot(id).value()`, a control names
  a destination (`area(id).enter()`, `slot(id).set(value)`), and the binding gets the session
  there. One destination at a time, never dropped silently (`sync()`, `stuck()`, `retry()`).
  Guide: `docs/session-binding.md`.
- UI pieces: `[lsArea]` (a tab or button bound to an area) and `<ls-sync-notice>`.
- `LeanScopeSessionService`: `values()` (what the session holds, from the new `answers` event),
  `moveTo(ref)` (the server's move route), `submit(answer, { expectStep })`.
- No more guessing from titles: the hub's options name their choreo (`x-choreo`) and what is
  missing (`x-disabledBy`), agent server 0.210.0. Against an older server an area may still state
  a deprecated `legacyTitle`.
- The recordings page runs on the binding throughout; `HubViewState`, `hub-choice.ts` and the
  page's own session effects are gone. What changed for the user:
  - The player opens and closes with the session: "Abspielen" in the support widget opens it,
    leaving the play task closes it.
  - "×" on a recording asks the session for another one (the browse task) instead of hiding the
    recording locally, so page, widget and URL agree.
  - The "Analyse" tab is closed, with the reason as its tooltip, while the session offers no way
    there (no recording picked yet).
  - Documents and the cast of an own discussion are handed over through the same binding.

## 0.21.0 — 2026-12-22

**Screen and session stay in step.**

- A click that implies a task (the tabs "Diskussion" / "Analyse", ▶, a recording tile, "×") names
  one destination for the session; the last click wins. The session is walked there one answer at
  a time, and waits while the session works, without a time limit.
- While the session is on its way, the tab points to the destination, the status says
  "Wechselt …", and the tiles and the analysis form take no input.
- When the session does not follow (it asks something that offers no way there, or refuses an
  answer), the screen goes back to where the session is and a banner says so, with
  "Nochmal versuchen". Before, the move was dropped after 45 s with a console line only, and the
  screen stayed on a task the session was not in.
- The tab follows the session both ways now, also when an answer in the support widget moved it.
- When the session asks for a recording (the browse task, also entered from the support widget),
  the page shows the recordings to pick from instead of the one picked before; the recording the
  session then takes is the one shown. Closing a recording while the session already asks for
  one no longer reports a failed move.
- The "Analyse" tab shows its question form whenever the session is in the analysis, whatever
  the page knows about the recording.
- The status says "Arbeitet …" only while the session works, no longer while it waits for the user.
- A launch from the page names the choreo the session runs now, not the one the page was opened with.
- `docs/apps-contract.md` §5: every question a task asks carries `back`. 🔎 Aufnahme befragen
  (repository 2449) now offers "Frage stellen" or "Zurück zur Übersicht" from its first question
  on, so the analysis can be left before anything was asked.

## 0.20.4 — 2026-12-21

**The app brings its Config (agent server 0.209.0).**

- Session behaviour (`autoStart`, `autoTransition`, …) comes from the app resource's own Config (an
  app →REFERENCES→ Config edge) instead of the entry choreo's. A hub app's choreos attach no
  Config: in the app's session they run under the app's. `docs/apps-contract.md` says so. No code
  change.

## 0.20.3 — 2026-12-21

**`supportMode` shows the support widget again.**

- `agentUiUrl` names the agent server's UI again (`https://dev.agents.leanscope.ai`). It was emptied
  in 0.18.1 to switch the widget off, so no `supportMode` could bring it back.
- `off` (or no `supportMode`) never shows the widget: the page answers every question itself, as
  since 0.18.1. The rule from before 0.18.1 (show the widget while the session asks something the
  page has no place for) is gone.

## 0.20.2 — 2026-12-21

**The app brings its theme (agent server 0.208.0).**

- The app's page is the `uiBaseUrl` of the app resource's own theme (an app →REFERENCES→ Theme edge)
  instead of each choreo's theme. A hub app's choreos attach no theme: in the app's session they
  wear the app's. `docs/apps-contract.md`, `docs/hosting-apps.md`, `AGENTS.md` and the README say so.

## 0.20.1 — 2026-12-21

**An app resource can name its `supportMode`.**

- Agent server 0.207.0 reads `supportMode` from the 🧩 Custom Agentic Session App resource and
  puts it on the address it opens the app at, so a launch from LeanScope classic carries it. The
  app keeps that value. Only a `supportMode` on the page's own address replaces it.
- `docs/apps-contract.md`: the parameter in the app resource table and where the mode comes from
  (page, then the app resource, then `off`).

## 0.20.0 — 2026-12-21

**`&supportMode=` keeps the support widget on the page for the whole session.**

- **A new address parameter, `supportMode=off|reactive|proactive|dev`.** `off` (also when absent)
  is the enduser's view, unchanged: the widget only appears while the session asks something the
  page has no place for. Any other mode keeps one widget for the whole session. It is no longer
  hidden while the page answers the hub, the player runs or a recording shows, so its chat can be
  read next to the screen and the URL's `choreo=`.
- **The widget gets the same name on its URL** (`…&supportMode=reactive`), plus `hostSlots` for the
  fields the page answers itself (hub choice, recording, back). For those it points to the page
  instead of offering a second form. `reactive` (no quick messages) and `proactive` need agent
  server 0.206.0; an older widget ignores both parameters and shows every form.
- **The mode stays on the address**: through the launch (whose address names none), the restart,
  the login and the app list (`/apps?supportMode=…`).

## 0.19.3 — 2026-12-17

**A session that is over says so.**

- When the hub's session ends (e.g. at its fixed expiry) or loses its connection, a banner says
  so and offers "Sitzung neu starten". Before, the page showed nothing, and the next recording
  picked timed out with "Die Aufnahmeauswahl hat nicht geantwortet".
- A recording picked while the session is still at work (e.g. answering in the Analyse tab) keeps
  waiting instead of timing out after 45 s.
- A real timeout now says "Die Sitzung hat die gewählte Aufnahme nicht übernommen" and logs the
  task that runs and what it asks (`[hub] the pick of … found no way to browse`).

## 0.19.1 — 2026-12-17

**A second question in the Analyse tab gets its answer.**

- **The question goes in with the option.** After an answer the session offers "Frage stellen"
  or "Zurück zur Übersicht" as options without their own form; the app now sends the question
  together with the option (`{ selectedNeed, needInput: { message } }`) and, should the session
  still ask for the text alone, sends it there again.
- **Workaround: the question names the recording.** The task's answering step does not see the
  `selectedRecording` answered in the 📂 task, so the app appends `(selectedRecording: <guid>)`
  to each question (`withRecording` in `state/analysis.ts`; the tab shows the question as typed).
  To be removed once the agent server shows a task the answers of earlier tasks in the session.
- While the analysis runs, the console logs what the session asks (`[analysis] the session
  asks …`), marked whether the tab understood it.
- In repository 2449, the answering step's prompt now carries tested `uxmData` queries and a
  retry rule (not part of this build).

## 0.19.0 — 2026-12-17

**The Analyse tab asks questions about the recording picked** and shows qualitative answers.

- **A fourth hub task.** The tab is the control of the hub's new task "🔎 Aufnahme befragen"
  (choreo `ask-recording` in repository 2449): with a recording picked, the session enters it in
  the background; back on "Diskussion" it returns to the hub. Without a recording the tab says to
  pick one first.
- **Qualitative answers.** The choreo answers from the recording itself, through the
  repository's own LeanScope MCP server: themes, agreement and disagreement, verbatim quotes with
  the speaker's name. No numbers, no charts. Answers render as Markdown.
- **The task's loop.** After each answer the session asks "Frage stellen" or "Zurück zur
  Übersicht", each option with its own form; the app answers it as
  `{ selectedNeed, needInput }` (`questionAskOf`, `backAnswerOf` in `model/hub-choice.ts`).
- The questions and answers are kept in the page (`AnalysisState`) and cleared when another
  recording is picked; a reload starts with an empty list.

## 0.18.0 — 2026-12-17

**Comments get their own row** on the timeline, instead of a 🗨 button on each phrase.

- **Kommentare row**, topmost and pinned like the guide and stimuli rows. Each commented phrase
  shows as a white pill (🗨 and the number of comments) at the start of its step; hovering a pill
  shows the comments, a click opens them to read, write and delete.
- **Commenting by clicking the row.** Over the empty row a short line in the track heads' colour
  snaps to the start of the phrase under the mouse; resting there says what a click does. A click
  opens that phrase's comments with the text field focused. The phrases themselves carry no
  comment button any more.
- **"Zum nächsten Kommentar"**, right of ▶: the cursor jumps to the next commented phrase after
  the time selected (also while playing); off after the last one.
- **One read per recording.** A recording's comments are read together when it is shown, through
  the agent server's new `GET {controllerUrl}/recordings/<scenario>/comments` (0.203.0)
  (`LeanScopeSessionService.listRecordingComments`), instead of one read per phrase.

## 0.17.0 — 2026-12-16

The recordings app as **one hub session per user**, on the agent server's apps contract 0.200.0
(`docs/apps-contract.md`). Breaking for anyone who links to the old app paths.

- **New app address.** `?repo=<id>&app=<app ref>&choreo=<running choreo ref>` replaces the path
  `/<repositoryId>/<appGuid>` (old paths fall back to `/`). A ref is a `customId` or a `_guid`.
  `AppAddress` (`src/app/leanscope/app-address.ts`) is the only place that knows the scheme.
  `sessionToken` leaves the address bar at once and stays in the tab's sessionStorage, bound to
  `repo/app`.
- **Launch and resume.** The address without a token launches the app for the signed-in user
  (`POST /api/v1/apps/:appRef/launch`, `overrides.choreo` from `choreo=`); an app with
  `sessionScope = account` brings back the same session every time. A token whose session is gone
  (`404`/`410` on `/config`) is forgotten and the app launched again. `resetSession=1` starts
  over. Launch errors (`unknown-app`, `not-offered-by-entry`, `ambiguous-ref`,
  `api-keys-required`) are shown as such. `/apps` lists every app the login reaches
  (`GET /apps?name=` answers 400 now).
- **The hub.** The session's `choreo` events say which task runs (pick, play, comment, or the hub
  itself); the page follows them and keeps `choreo=` in step. The app's controls answer the hub
  in the background: picking a recording, ▶ and commenting move the session to that task.
  Without a recording, the page shows the released recordings as tiles; a recording shown is the
  page, whatever task runs.
- **Released recordings** come from the published query `released-recordings` instead of the
  `inventory` event.
- **Playback is back** (▶): the app's own session speaks each turn in its persona's voice
  (`POST {controllerUrl}/speak`). No player choreo, no `/handoff`: `startSibling()` is gone.
- **Comments.** Each phrase on the timeline has a 🗨 button: read, write (1–4000 characters) and
  delete comments through `…/steps/<step>/comments`, stored in the recording's repository. Not
  allowed to write: "Melde dich an, um zu kommentieren."
- **Theme from the session**, not the URL: `GET …/theme` and `theme` events, also for the
  support widget. The `theme` / `themeMode` parameters are gone.
- **Support widget:** with a quick message (`hint`) it stays at its anchor like when minimized.
- **Stale session reads** are retried twice; then a banner offers to restart the session.

## 0.16.0 — 2026-12-13

- **Session-scoped reads, no query guids in `.env`.** The app reads the repository only through a
  session: the one LeanScope launched it with or, signed in, the entry choreo's session it creates
  on load (`LeanScopeLaunch.adopt()`). It finds the five recording queries by their **key** in
  `GET {controllerUrl}/choreo/resources` (`recording-steps`, `recording-scenario`,
  `recording-relationships`, `recording-resources`, `recording-personas`), a parameter
  ❓Repository Query declares and each query sets on its `IS` edge. Needs the agent server's fix that
  reads keys from `IS` edges. The Bearer route `/api/v1/queries/<guid>?repositoryId=` and
  `LeanScopeSessionService.runQuery()` are gone. Proposal for the agent server:
  `docs/proposal-session-scoped-app-reads.md`.
- **Fewer settings.** `APP_RECORDING_*_QUERY_GUID`, `APP_STUDY_QUERY_GUID`,
  `APP_INGEST_CHOREO_GUID`, `APP_PLAYER_CHOREO_GUID` and `APP_ANALYSIS_CHOREO_GUID` are removed.
  A deployment needs only the login values (and `APP_NAME`, `APP_BRAND`).
- **One view.** The entry choreo is the discussion: the "Studie" and "Analyse" tabs, reading in
  documents (ingest) and playing recordings in the personas' voices (player) are removed. Player
  and analysis come back as handoff sessions. The recording switch now sits in the middle of the
  top bar, with ✕ to close the recording. Documents the session asks for are dropped on the timeline.

## 0.15.0 — 2026-12-13

- **The agent server's apps contract (0.191.0).** Opened by LeanScope, the app runs everything on
  its session token. Side sessions (player, analysis, ingest) start through
  `POST {controllerUrl}/handoff`. Reads run **published queries only**
  (`POST {controllerUrl}/queries/<guid>` with `{ variables }`); signed in, the same queries run with
  the login as Bearer. The app sends no GraphQL documents of its own any more.
- **Released recordings.** The recordings to pick are the ones the entry choreo's 🍱 Inventory
  releases (`availableSessions`), sent in the session's first `inventory` event, titled by its
  schema. Nothing released shows "Es wurden noch keine Aufzeichnungen freigegeben."
  Signed in, the entry choreo's session is created with the page but not started (`prepare`), so
  the list is there even with a `?recording=` link; starting the discussion opens that session's
  gate instead of creating a second one.
- **Faster recordings.** A recording is read with the five queries of `🗂️ Recorded session
  queries` in three waves (steps + scenario; relationships + personas; resources) instead of
  nested reads. Stimuli show at their public image URL, without the private file route.
- **Damaged recordings.** Steps with several starting points show an error instead of a guessed
  order.

## 0.14.0 — 2026-12-10

- **Custom Agentic Session Apps.** The app can be installed in a repository as an app resource and
  opened from LeanScope classic's home screen: classic starts the session and opens
  `<uiBaseUrl><name>/<repositoryId>/<_guid>?sessionToken=…`. The token leaves the address bar
  right away (`LeanScopeLaunch`), the session's `/config` names repository and choreo, and without
  a login the repository is read through the session's own routes. Contract for classic:
  `docs/apps-contract.md`. Needs the agent server's apps routes
  (`tasks/todo-custom-agentic-session-apps.md` there).
- **App picker.** Opened directly, a deployed app asks for a login and lists the app resources
  named `APP_NAME` in every repository the user reaches (`/apps`); `/<repositoryId>/<_guid>`
  launches one. With `LEANSCOPE_CHOREO_SCENARIO_GUID` or `LEANSCOPE_REPOSITORY_ID` set, `/` opens
  the discussion as before.
- **One path per app.** `npm run build` builds for `/<APP_NAME>/` (default `group-discussion`) into
  `dist/site/`, with its `_redirects`, so several apps share one customer domain
  (`docs/hosting-apps.md`). Only LeanScope may frame the app (`frame-ancestors`).

## 0.13.0 — 2026-12-06

- **Sections not visited take no time.** Guide sections the discussion has not reached are no
  longer laid out with their planned minutes: the Leitfaden track shows them as letters only,
  right after the last reached section, so what really happened gets the whole width. The
  timeline shows real lengths (`m:ss`) for reached sections; the sidebar's sections show no time
  at all; the player strip shows only reached ones. This also holds before the discussion.
- **"Zum Anfang".** A quiet icon button left of Play moves the cursor back to 0:00 (also while
  playing) and scrolls there.
- **Time markers.** A click in the time axis sets a marker (handle + line); Shift+click adds
  another one, and `M` while hovering the timeline adds one where the cursor line is. The cursor
  snaps to markers nearby, a new marker snaps to the cursor, a click on a handle jumps there, and
  its × (or Delete on the focused handle) removes it. Hovering the axis shows a ghost handle, and
  resting there explains what a click does. A click in the axis no longer moves the cursor.

## 0.12.0 — 2026-12-04

- **The recording picker offers only session records.** It lists scenarios whose `customId`
  starts with `session_`: the new `type: Session` records (leanscope-agent-server 0.179.0 on) and
  legacy `Conversation` ones. A plain generated conversation is no longer offered; the agent
  server's *Convert to session* plugin turns it into a session record. `?recording=<guid>` is
  unchanged.
- **Steps that `REFERENCES` a resource show it.** A step's stimulus image and topic count when
  the step links them with `REFERENCES` as well as `HAS`, as converted sessions do.

## 0.11.1 — 2026-11-26

- **Recordings skip the agent server's JSON envelopes.** A step whose `line` is an envelope
  (`{"kind":"review",…}`, `{"kind":"handoff",…}`) is no spoken turn but keeps its time on the
  clock. A review that carries a `note` reads as that note (`model/step-line.ts`, as the server's
  `spokenTextOfLine`). Live sessions use the same rule.
- **A stand-in moderator shows their own role.** When no speaker of a repository recording has
  the Group Role `Moderator`, the first speaker still takes the top track, but the badge shows the
  persona's primary role (`primaryRole_.role`) instead of "Moderator", e.g. a CUA session's tester.

## 0.11.0 — 2026-11-24

- **Session records are recordings.** The recording picker now lists every `Conversation`
  scenario, the agent server's session records (`customId: session_<token>`) included. Since
  leanscope-agent-server 0.172.0 they carry persona guids and step lengths when the choreo's
  repository is the session repository, so the timeline shows them like a recorded discussion.
- **Centigrade brand pack** (`APP_BRAND=centigrade`, `public/brands/centigrade/`), from the
  Centigrade web styleguide: NoiGrotesk, brand blue `#006bcd`, cool neutrals, 0.5rem corners, the
  service colours as chart palette, a dark variant for player mode, wordmark and favicon.

## 0.10.3 — 2026-11-17

- **The Wahlplakate demo opens without a login.** `npm run demo:wahlplakate` (APP_DEMO built in)
  and `?demo=wahlplakate` show the bundled recording without signing in (`demoOrAuthGuard`,
  `src/app/features/discussion/demo.ts`); the login page links to it ("Demo Wahlplakate ansehen").
  The start page asks for a login first: `npm start`, a deployed build (no APP_DEMO), a
  repository demo such as `stadtwerke`, and `?recording=` on top of the built demo.
- **The busy animation comes from the brand pack.** `busyLine` in `brand.json` names an SVG
  (`public/brands/<id>/busy-line.svg`) whose first path is the line `app-loading-line` morphs;
  mindline's is the m of its emblem, the default brand's a plain wave. No shape is left in code.
- **Favicon per brand** (`favicon` in `brand.json`). Mindline's is its emblem as on mindline.de,
  cut from `wordmark.svg`; `logo.svg` is now that emblem too (it was a made-up wave).
- **No brand left in code.** The player's busy button (`app-loading-mark`) draws the brand's
  busy line on its accent disc instead of a built-in emblem, and without `APP_BRAND` the app
  takes the `default` brand. Mindline is one brand pack in `public/brands/`, nothing more.
- **Login:** the e-mail field has the focus from the start, and the LeanScope logo sits subtly in
  the top-right corner next to the brand logo.

## 0.10.2 — 2026-11-17

- **A repository recording brings its guide along.** The recording's own query now reads the
  guide resource's text, so the guide no longer needs a second query (that one failed with
  "Query upstream request failed", 502). A `.vtt` that names its guide under `sources` still
  reads it with `GUIDE_BY_GUID`.

## 0.10.1 — 2026-11-17

- **The app opens in the "Studie" view.** Without `?view=`, the study is shown first;
  `?view=discussion` opens the discussion. Picking a recording still switches to the discussion.

## 0.10.0 — 2026-11-17

- **The app holds no secret any more: its user signs in.** A login page (`/login`, LeanScope
  account, e-mail and password) replaces the access token and the LLM keys in `.env`. The login
  is the Bearer of `POST /api/v1/sessions`; the agent server runs the session on its own keys
  when LeanScope confirms the user reaches the repository. "Abmelden" is in the header.
- New in `.env`: `LEANSCOPE_REPOSITORY_ID` (a login names no repository), `LEANSCOPE_SUPABASE_URL`
  and `LEANSCOPE_SUPABASE_ANON_KEY` (the login; public values). Gone from the app:
  `LEANSCOPE_PERSONAL_TEAM_REPOS_ACCESS_TOKEN` and every `LEANSCOPE_*_API_KEY`. They remain
  optional in `.env` for the coding agent only (`npm run connect:claude`) and never reach the
  bundle. The build constant is now `LEANSCOPE_ENV`.
- **Deployable on Netlify:** `netlify.toml` (build, routing, and `SECRETS_SCAN_OMIT_KEYS` for the
  app's settings). Without a `.env`, the build reads the settings from the environment variables.
- `LeanScopeAuthService` (sign in, renew, sign out; login kept in `sessionStorage`) and
  `authGuard`. A URL with `?sessionToken=…` still opens without a login.
- `RepositoryResourcesService` reads as the signed-in user and sends `?repositoryId=<id>`.
  **This needs an agent server change that is not built yet**
  (its `tasks/todo-login-jwt-repository-reads.md`): until then, recordings from the repository,
  portraits, stimuli and the guide do not load.
- The player no longer asks for `LEANSCOPE_ELEVENLABS_API_KEY`: voices run on the server's key.

## 0.9.0 — 2026-11-17

- **Player mode keeps one session and jumps anywhere at once.** It no longer replays a `.vtt`
  through the player choreo: it asks the agent server (≥ 0.160.0) to speak a recorded step
  (`POST …/speak`), forward, backward or anywhere, in the same session. A jump costs only the
  synthesis of the target's first sentence instead of about half a minute, and playing no longer
  leaves a session record per jump in the repository.
- The step to be heard is asked for with `replace`, the one after it with `queue`; a step heard
  once plays from memory. Close drops what was asked and keeps the session.
- `APP_PLAYER_CHOREO_GUID` now names a **carrier choreo**: any choreo of the recording's
  repository with `autoTransition = false`. It needs no Document facet and no public `.vtt`.
- Only recordings read from the repository can be played; for a live discussion or a `.vtt` the
  Play button says so. `TranscriptPublisher` and `toReplayVtt` are gone.
- When the player's session ends, the message says why (`Die Player-Choreo ist beendet (error:
  …)`): `LeanScopeSessionService` keeps the failure a `session_ending` frame carries.
- The carrier choreo needs an AI-model resource. Without one, and without an OpenAI key, the
  agent server falls back to the retired `claude-3-5-haiku-latest` and the session ends at once
  (agent server `tasks/todo-retired-anthropic-default-model.md`).
- `LeanScopeSessionService` gains `speak()` and `cancelSpeech()`; the `tts_audio` /
  `tts_audio_end` frame types gain `requestId`, `cancelled` and `reason`.

## 0.8.4 — 2026-11-16

- The timeline's speech bubbles are bold at every level of detail, not only at "Titel".
- A click on a question badge in the timeline scrolls the question into view in the sidebar
  instead of opening it. It still opens with a click in the sidebar.

## 0.8.3 — 2026-11-16

- The player's tooltip shows the speaker's portrait (or initials) beside what they say.

## 0.8.2 — 2026-11-16

- The breadcrumb ends at the discussion guide on every tab. "Analyse" no longer adds a crumb of
  its own, as "Studie" and "Diskussion" never did.

## 0.8.1 — 2026-11-16

- **Scrubbing along the guide's pearl chain**: with the mouse on the chain in the left sidebar,
  the red dot jumps to the asked question nearest the mouse, and the timeline's red line moves to
  where it was asked, scrolling it into view. A click on the chain moves the cursor there. This is
  the reverse of scrubbing the timeline.

## 0.8.0 — 2026-11-16

- **A recording opens straight from the repository, without a `.vtt`.** The card "Aufzeichnung"
  under "Studie" (and ⋮ → "Aufzeichnung aus LeanScope öffnen …" on the timeline) lists the
  recorded discussions of the connected repository (its `Conversation` scenarios; the agent
  server's session records are left out). The one picked is read from its steps and stays in the
  URL as `?recording=<scenario guid>`. No recording is built into the app.
- **The timeline comes from the steps**: the turns follow the scenario's active branch, a step's
  `duration` is the length of its turn, and a turn starts where the turns before it end (the rule
  of the agent server's export, so both look the same). Each turn keeps its step guid.
- **Stimuli and guide come from the steps too**: a file resource a step has was on screen during
  that turn, and the guide is the `📋 Interview Guide` the scenario attaches. A step's topic lists
  the guide questions it covers, so a moderator turn is only assigned to one of those
  (`matchQuestions` with `topics`).
- **`npm run demo stadtwerke` starts empty when its repository is connected**: nothing is read
  from the bundled `.vtt`, everything comes from the recording you pick. `?demo=stadtwerke` (or no
  token) still shows the bundled file.
- **"Studie" layout**: Aufzeichnung, Leitfaden and Screener sit in one row at the same height, the
  Stimuli below them across the full width, side by side. Every file is listed once, also when
  the timeline shows it several times.
- **`.vtt` stays** as the second way in: drop, import, export and the demos work as before.
- **Player:** unchanged for now. It still hands the transcript to the player choreo as a file and
  starts a new session for a jump back. One session that speaks any step needs the agent server
  to replay a recorded scenario: proposed in leanscope-agent-server
  `tasks/todo-replay-recorded-scenario.md`.

## 0.7.1 — 2026-11-16

- **An Angebot dropped onto a recording is ignored** without a notice: the .vtt brings its own
  study.
- **The Stimuli zone shows its stimuli** one below the other at the zone's full width (images as
  thumbnails, PDFs by name), and grows downwards with them. It now sits between Leitfaden and
  Screener.

## 0.7.0 — 2026-11-16

- **New tab "Analyse": ask the study a question, get a chart.** A new choreo reads the
  guide, the stimuli, the personas and the transcripts in the repository and answers with a short text, a chart (bar, grouped, 100 % stacked, donut or heatmap) and the
  quotes behind it, each with the speaker's portrait and the guide question's code.
- **While it works**, the card shows what it does right now (from the choreo's tool calls, e.g.
  "Leitfaden, Personas und Transkripte abfragen") with the animated mindline line and the
  seconds, as in mindline-data-dashboard.
- **The guide stays on the left** and folds away like in the discussion. An open question shows
  its answers from the discussion, and "Auswerten" puts a question about it into the input.
- **Sample questions** fill the input with a click: the study's research questions first, then a
  few built-in ones. After the first answer they sit in a drawer above the input.
- **One session takes question after question**: the choreo loops on its question (a need with
  `revisitingScenarioStepRefs`).
- **The choreo** "📊 Analyse der Studie – Stadtwerke Lindenau" (repository 2449,
  `b25d6c7c-9917-4cc6-ad34-d65a6af034b2`) has the repository's MCP server
  (`https://dev.api.leanscope.ai/mcp/2449`) and Claude Sonnet 5.5 attached as resources. The
  agent server sends the session's own token to the MCP server, and the model runs on
  `LEANSCOPE_ANTHROPIC_API_KEY`. Set its guid as `APP_ANALYSIS_CHOREO_GUID` in `.env`. A Mistral
  Large resource is there too, detached: the agent server crashes on Mistral after MCP tool calls.
- **The answer contract**: every answer ends with a ```finding JSON block
  (`src/app/features/analysis/finding/finding.types.ts`), parsed tolerantly; without one, the
  text is shown as it is. Charts are drawn with ECharts (new dependency), in the brand's chart
  colours. Ported from mindline-data-dashboard.

## 0.6.1 — 2026-11-16

- **The speaker's portrait sends out rings in player mode**, like the mindline busy mark: they
  grow out from under it, thin out and fade, turning from red into the speaker's colour. Every
  syllable of the voice sends out a ring, as big and strong as it is loud. Without a voice they
  beat evenly.
- **The speaker stays in the frame until their voice has finished**, also when it takes longer
  than the transcript says; before, the next speaker took over too early.

## 0.6.0 — 2026-11-16

- **Player mode: hear the discussion.** Once the timeline has phrases, the red Play button opens a
  dark, full-window view with the Panelroom preview as large as it fits and a speech bubble high
  enough for long turns. The personas speak the phrases with their ElevenLabs voices from the
  cursor on, and the cursor follows the voice. Nothing can be selected there.
- **Below the preview, the whole guide fits in one row of sections**, with the current section's
  name. The mouse over the row shows a light second cursor and what happens there (time, section,
  who says what); a click jumps there.
- **Play becomes Pause while it speaks**, and the animated mindline emblem while a voice is being
  prepared. Pause cuts the speech off; Play goes on with the same turn. ✕ or Esc closes player
  mode and keeps the cursor.
- **The voices come from a separate player choreo** (`APP_PLAYER_CHOREO_GUID`), built on the agent
  server's transcript replay; see "Player choreo" in the README. The app puts the timeline's
  transcript where the choreo reads it before each session, starting at the cursor, so the two
  can't get out of step. That file is public.
- A turn heard once is replayed from memory. A short jump ahead is stepped through in the running
  session; a long one, or one back to a turn not heard, starts a session at the target.
- `npm run publish:transcript` creates the public file a player choreo names.
- With an empty timeline the Play button still starts the discussion. "Diskussion neu starten"
  moved into the ⋮ menu.
- `LeanScopeSessionService` has `setTts()` and `continue()`.

## 0.5.2 — 2026-11-16

- **A role badge fills with its persona's colour on hover**, with dark or light text, whichever
  reads better; its tooltip shows the full role. It is no longer selectable as text.
- **The ring around a selected avatar on the timeline is in the persona's colour**, like the badge
  outline (dark grey without one).
- The speaker names in the timeline's track heads are bold.
- **An opened question in the Leitfaden shows each speaker's portrait** in front of their answer
  (the initials when there is no image).

## 0.5.1 — 2026-11-16

- **A role badge is outlined in its persona's colour** (`Persona.backgroundColor`), on the
  timeline tracks and in the Steckbrief. A persona without a colour keeps the grey outline.
- **The moderator looks like the participants:** the Steckbrief shows a "Moderator" badge, outlined
  in the moderator's colour like the timeline's. The colour comes from the `.vtt` file or the
  repository, so it shows for recordings; a live session's roster carries no colours yet.
  "Transkript exportieren" writes the moderator's colour into the file.
- **The Steckbrief's role badge has its own line** between name and demographics, so a long role
  no longer cuts the name.
- On a narrow timeline the participants' icon is centred like the other track icons.

## 0.5.0 — 2026-11-16

- **A recording brings its guide along by reference.** The server's `.vtt` export (agent server
  0.158.0) names the discussion guide it was made from under the top-level `sources`. The app
  reads that resource from the token's repository and shows it as the Leitfaden: each `##`
  heading of the guide's markdown is a block, each bullet a question. A file with its own
  `study.guide` keeps it.
- **The turns are assigned to the guide's questions by their words.** The export has no `[q_…]`
  tags, so the app matches each moderator turn to the question it paraphrases (no LLM). The
  stimulus on screen tells the same question about two campaigns apart, and a stimulus that comes
  on opens its block. This is a heuristic: on the Stadtwerke recording most moderator turns land on
  the right question, and a free paraphrase can be missed.
- **A matched question is never ticked as done.** The match is a guess made after the discussion,
  so questions and blocks show as asked, not as answered by everyone.
- **A red dot in the Leitfaden shows where the timeline is.** While you scrub over the timeline
  it slides to the question at that moment, and the list scrolls to keep it in view.
- **A question's badge on the timeline stays in view:** zoomed in, it sticks to the left edge
  while its question runs, like the guide blocks and the stimuli.
- "Transkript exportieren" writes the matched guide and its tags into the file, so the result
  needs no repository to show its Leitfaden.
- The `stadtwerke` demo names its guide.

## 0.4.6 — 2026-11-16

- **The server's own `.vtt` export shows its stimuli.** The app now reads the top-level
  `fileResources` that **Export Transcript (.vtt)** writes (agent server 0.157.0) as stimuli; a
  hand-written `study.stimuli` still wins when a file has both.
- **A repository stimulus shows as an image, not as its name:** when the file states no
  `mimeType`, it is taken from the fetched file itself. A file that occurs several times is
  fetched once.

## 0.4.5 — 2026-11-15

- **The moderator can come from the repository.** A `.vtt` that names no moderator itself (only
  `actorRef`s) is no longer refused: the app asks the token's repository which of its personas
  has the Group Role `type` `Moderator` (a resource relationship on the persona). The file's own
  `parameters` or `moderator: true` still win.

## 0.4.4 — 2026-11-15

- **The stimulus fills the Panelroom's left area** instead of a fixed 10–18rem width.
- **Stimuli and guide blocks keep their label in view:** zoomed in, thumbnail and name stick to
  the timeline's left edge while the item runs past it.

## 0.4.3 — 2026-11-15

- **No query guid for the portraits.** The app sends its own personas query to the agent server
  (`POST /api/v1/queries`, agent server 0.156.0), so `APP_PERSONAS_QUERY_GUID` is gone and no
  repository needs a "Personas nach Guid" resource.
- **A recording's cast is complete:** its participants no longer show "Die Persona wird aus dem
  Screener erzeugt …", and the Steckbrief leaves out an empty profile.

## 0.4.2 — 2026-11-15

- **Demos belong to their repository.** `npm run demo:<name>` (or `npm run demo <name>`) lays `demos/<name>/.env` (gitignored,
  outside `public/`) over `.env` and opens that demo; see `demos/README.md`. Only that one
  repository's token reaches the bundle. `LEANSCOPE_AGENT_SERVER_URL` can point the app at another
  agent server, e.g. a local one.
- **A recording reads what it names from the repository** (agent server 0.154.0), with the token
  and without a session:
  - the portraits and profiles of its personas (`actorRef`), through the published query
    "Personas nach Guid" (new `APP_PERSONAS_QUERY_GUID`);
  - stimuli named by `resourceRef` + `fileRef` instead of `url`.
  The recording's own values win. Without a token it shows as before.
- **Actor traits by guid.** An actor's `parameters: [{ ownerRef, resourceRef, parameterRef, value }]`
  name its traits: the Group Role `type` `Moderator` marks the moderator (`moderator: true` is
  still read), the Segment's `sharePercentage` shows as `segmentSharePercentage`. The export
  writes them back.
- **Demo "stadtwerke"** names its four campaign images by resource and file, timed to the
  transcript, and its actors' traits by guid; the PNGs are no longer in the app.
- **Handed to the LeanScope Classic team:** the plan for their `.vtt` export (manifest, traits by
  guid, guide from the scenario's sections, summaries as step titles, every linked resource by
  guid). The format itself is documented in `vtt-import.ts`.

## 0.4.1 — 2026-11-15

- **Drop a recording.** A self-contained `.vtt` dropped on any document zone of the Studie tab or
  on the timeline, or picked in the Leitfaden zone, is shown as a recording, and the app switches
  to the discussion. It no longer goes to the session's input slots.
- **Demo "Stadtwerke Lindenau"** (`?demo=stadtwerke`): the LeanScope Classic export of the
  focus group, converted to the manifest format (Maren moderates; `segmentSharePercentage` per
  customer). The demo's files are sorted into `documents/`, `stimuli/` and `transcripts/`. The
  Classic export itself is kept and refused until it carries a manifest.
- **Drop zones keep one height:** every hint reserves two lines, and the icon sits by the title.

## 0.4.0 — 2026-11-15

- **The choreo's inputs land where the app has a place for them.** When the session asks for an
  input slot the app knows, the app goes there and highlights it:
  - Angebot, Skript (Leitfaden), Screener and Stimuli: their drop zones on the Studie tab.
  - Moderatorin and Teilnehmende: their heads on the timeline.

  A document dropped before it is asked for is handed over as soon as it is.
  Slots are matched by their key (the facet's `key` or its override), not by facet guid, since
  one facet can back several slots. `PendingQuestion.facetGuid` is still there for other uses.
- **The session's chat runs in the agent server's support widget**, which can be collapsed and
  moved. The generic question form under the timeline only shows when there is no widget
  (`agentUiUrl` empty).
- **The widget comes in the choreo's theme and sits next to the question.** The app forwards
  `?theme=` / `?themeMode=` from LeanScope to the widget. While a slot is asked, the minimized
  widget sits next to the highlighted place. That is a stopgap until the agent server can place
  it. The question itself is to show in the widget's handle; the plan for the agent server is in
  `docs/agent-server-widget-plan.md`.
- **Documents always answer the input slots**, also before a session runs (held until asked). The
  ingest choreo only reads them in when it is set up and no session runs. The Studie tab no longer
  shows the banner about `APP_INGEST_CHOREO_GUID` / `APP_STUDY_QUERY_GUID`.
- **Pick the cast on the timeline.** The "Teilnehmende" head is always there. Its ▾ opens the
  session's persona roster to add participant rows, × removes one, and "Übernehmen" answers the
  slot. The moderator's head has its own ▾.
- **The director is not the moderator.** In a choreo with input slots, the moderator and the
  participants are the ones its slots name. The director (who asks for the inputs) speaks in the
  widget and gets no track.
- **Choreo "Moderationsschleife – Stadtwerke Lindenau (Studie)"** (repo 2449) now also asks for
  the Angebot, the Screener and the Stimuli.
- Fix: a step frame arriving just as the pending question was being read could be missed, so a
  question stayed unseen.

## 0.3.11 — 2026-11-13

- **The red Play button starts the discussion.** The separate "Diskussion starten" button is
  gone. The Play button on the timeline starts or restarts the discussion, and it is off while
  one runs, while a recording is shown, or while the setup is incomplete.
- **`npm run check:token`** asks LeanScope whether the token in `.env` is accepted and which
  repository it opens, the same check the agent server makes. It never prints the token.

## 0.3.10 — 2026-11-13

- **Replay a choreo straight from the app.** "Diskussion starten" works with the choreo guid,
  your access token and one LLM key alone. `APP_INGEST_CHOREO_GUID` and `APP_STUDY_QUERY_GUID`
  are optional now: without them the Studie tab says what is missing, and the discussion still
  runs.
- **Participants from the session.** When no screener names the participants, they are whoever
  speaks in the session. Names and portraits come from the agent server's `actors` frame, which
  `LeanScopeSessionService.actors()` now exposes. The first speaker is the moderator. This also
  applies to a session opened from LeanScope Classic.

## 0.3.9 — 2026-11-13

- **The app opens from LeanScope Classic.** When the agent server's `run-choreo` plugin opens
  the app at the theme's `uiBaseUrl` (e.g. `http://localhost:4200/`) with `?sessionToken=…`, the
  discussion page follows the session the plugin created and opens its start gate, instead of
  creating a session of its own. The new `LeanScopeSessionService.attach(sessionToken)` needs no
  access token, choreo guid or LLM key. An unknown or ended session now shows an error.

## 0.3.8 — 2026-11-13

- **Persona portraits from the public catalog.** A participant without an image of its own gets a
  portrait picked by meaning from the agent server's public catalog
  (`GET /api/v1/resources/public/match?kind=image&q=…`, agent server 0.151.0), described by its
  role, demographics and profile. The Bürger dialog demo carries such match URLs in its `.vtt`.
- **Initials when an image fails.** An avatar whose image cannot be loaded shows the initials
  instead of a broken image (Steckbrief, panel room preview and timeline).

## 0.3.7 — 2026-11-12

- **Stimulus without a caption** in the panel room preview: name and credit only as a tooltip on
  the image, which now uses the full height of the left area and keeps clear of the speaker.
- **No jump when the stimulus resizes.** Its bottom edge stays on the bubble's lower edge, so only
  the top edge and the width animate.

## 0.3.6 — 2026-11-12

- **The moderator can be selected.** Her seat in the panel room, her track head and her clips
  select her like any participant, so the Steckbrief can follow what she says.
- **Steckbrief as a speech bubble.** The current or last turn hangs from the portrait with a
  pointer, its label and time below it. While the panel room preview is open, the turn is left
  out (the preview shows it already).
- **Stimulus drawer.** The stimulus slides up from the bottom of the white Steckbrief in a drawer
  with a soft top shadow, the image whole and aligned with the bubble. It lies over the sheet, so
  nothing moves when it comes or goes.
- **No more jumping while following.** Rows no longer shrink when a long profile overflows, and
  the moderator and participants share one layout.
- **Stimulus titles hidden** in the panel room preview for now.

## 0.3.5 — 2026-11-12

- **A real speech bubble in the panel room.** The bubble now has a pointer whose tip sits below the
  centre of the speaking portrait, and the bubble starts right below it. The name and timestamp
  stand to the right of the pointer, above the bubble.

## 0.3.4 — 2026-11-12

- **Lettered pearls.** The block letter now sits inside the pearl, in the Leitfaden and on the
  timeline: green with a white letter when the block is done, outlined otherwise. The separate
  check icon and the "·" between letter and title are gone; timeline blocks always show their
  pearl.

## 0.3.3 — 2026-11-12

- **Steckbrief follows the timeline.** Without a selected persona, the right sidebar shows who
  speaks at the hover position (else the cursor), like the panel room preview but focused on one
  speaker: portrait with a red ring while speaking, profile, and the current turn ("Sagt gerade" /
  "Zuletzt gesagt") with its time. In pauses it stays on the last speaker; during the moderator's
  turns it shows the moderator. A pin button holds the shown persona; unpinning returns to
  following, and deselecting no longer folds the sidebar away.
- **No jumping while scrubbing.** The name sits on one line, the subtitle is always two lines high
  and the speech bubble four lines (longer turns end in an ellipsis and scroll on hover).

## 0.3.2 — 2026-11-12

- **Calmer role badges.** Roles are muted text in a subtle pill outline, no longer in the persona's
  colour. The moderator's badge keeps its grey fill so it stands apart.
- **Neutral initials.** Persona circles without a portrait use the speech-bubble grey with dark
  initials (preview seats, track heads, persona detail).
- **Speech bubble fits its text.** The bubble in the panel room preview keeps its height and
  shrinks long turns from 16 to 14 to 12 px. If that still isn't enough, the text ends in an
  ellipsis, a "Text gekürzt" label appears next to the speaker, and the bubble scrolls on hover
  (click the clip first, so the preview stays on it).
- **Stimulus in the preview.** The title stacks above the image, both right-aligned and anchored
  to the speech bubble's lower edge, in the moderator's and the participants' layout alike. Long
  titles end in an ellipsis with the full title in the tooltip; the credit link is clickable.

## 0.3.1 — 2026-11-12

- **Timeline toolbar polish.** A red Play button (later: start a live panel) sits on the border
  between the track heads and the tracks. The detail slider is centred between it and the menu,
  with a one-line and a multi-line icon at its ends and the level's name in a tip under the thumb.
  Zoom −/+ moved into the corner above the track heads.
- **Calmer tracks.** No more coloured lines in front of the guide blocks; the question badges are
  vertically centred in their track.

## 0.3.0 — 2026-11-12

- **Demo data is a file now: self-contained WebVTT.** One `.vtt` holds a whole recorded group
  discussion: the study (brief, guide, screener, stimuli) and the cast (personas with profile,
  OCEAN, colour, portrait) in a YAML manifest inside a `NOTE`, then one cue per turn. The cue
  identifier is the turn's title, `[q_…]` in a moderator cue opens a guide question, and the cue
  times are the clip times. It is the agent server's transcript format, extended. The server's
  parser accepts these files and only reports the extra keys. Format and rules:
  `src/app/features/discussion/model/vtt-import.ts`.
- **New demo: "Wahlplakate im Bürgerdialog"** (`?demo=wahlplakate`). Six fictional citizens of
  different age, mindset and political orientation talk with moderator Maren about the questions
  that decide their vote, and react to five real election posters from recent campaigns (SPD, Die
  Linke, CDU, AfD, Grüne), each reaction in character. The posters are loaded from their public
  URLs with a credit line in the preview. They are party and press images, not free licences:
  fine for local demos, to be replaced before anything is published.
- **The cruise demo moved into `public/demo/flusskreuzfahrt.vtt`** (`?demo`, or
  `?demo=flusskreuzfahrt`), unchanged on screen. `demo-study.ts` is gone.
- **Import and export round-trip.** "Transkript importieren (.vtt)" in the timeline menu shows any
  such file as a recording. "Transkript exportieren" now writes the full manifest, so an export
  imports back to the same screen.
- **Steckbrief: "Merkmale".** Personas can carry extra traits (e.g. "Politische Orientierung"),
  shown above OCEAN.

## 0.2.6 — 2026-11-12

- **Responsive discussion view.** On small screens or in portrait orientation the sidebars and
  their toggles disappear. The Panelroom preview has its own toggle in the header and folds up and
  down with an animation; it starts folded on short screens and is gone on narrow ones, leaving
  the stage to the timeline.
- **Timeline scrolls its own rows.** The timeline fills the stage and scrolls its tracks inside,
  with the time axis, the track heads and the Leitfaden, Fragen and Stimuli tracks staying put.
  The wheel scrolls the rows; Shift + wheel (or a sideways swipe) moves in time.
- **Narrow timeline.** Below 56rem the track heads shrink to avatars and icons, with name and role
  in the tooltip, and the clips switch to "Titel" (back to the previous level once there is room).
  Tooltips wrap instead of running out of the timeline.
- **Status light in the shell header.** The "● Demo" light moved from the page bar to the right end
  of the shell's header (`ds-status`); embedded without the shell, the page still shows it.
- **Fixes.** The page no longer runs past the right edge of narrow windows, and the timeline is no
  longer empty after switching from "Studie" to "Diskussion".

## 0.2.5 — 2026-11-12

- **"Titel" replaces "Balken".** The timeline's top detail level shows each turn as a 2–4-word
  title: participants with a leading emoji for their mood in that question ("😟 Preis zu hoch"),
  the moderator without. The title comes from the step's `title`, which the agent server is to
  write when the choreo opts in (`tasks/todo-step-titles.md` in `leanscope-agent-server`). Until
  then a turn shows its first four words. The demo turns carry hand-written titles.

## 0.2.4 — 2026-11-12

- **Panelroom preview with a fixed speaker frame.** The round of portraits rolls sideways until the
  speaker sits in a fixed red frame above the bubble, instead of enlarging the speaker. The dark
  grey ring outside marks only the selected persona, as on the track heads.
- **Stimulus in the free space.** While the moderator speaks, the stimulus is shown large left of
  the frame; once a participant answers, it shrinks below the seats that rolled to the left. A new
  stimulus flies in from the left and fades in.
- **Question as a badge.** The preview no longer spells out the guide question (the moderator
  words it anyway); its code badge sits in the top right corner, with the text as tooltip.

## 0.2.3 — 2026-11-12

- **Persona clicks jump the cursor.** Clicking a persona in the Panelroom preview or on its track
  head selects it and moves the red line to that persona's next turn; clicking it again
  deselects it.
- **Who speaks, at a glance.** The bubble under the red line turns red on the timeline (grey in
  the preview). The speaking persona's avatar gets a red ring inside, the selected one a dark grey
  ring outside.
- **Steckbrief as a right-hand sidebar.** The profile of the selected persona folds in and out on
  the right like the Leitfaden on the left, via its icon or by (de)selecting a persona.

## 0.2.2 — 2026-11-11

- **Polished discussion screen.** The timeline toolbar is compact: zoom strip and detail slider on
  the right, secondary actions ("Alles zeigen", transcript export) in a ⋮ menu. Speech text runs on
  to the speaker's next turn (faded past the spoken part); only the bubble shows a tooltip.
- **Timeline navigation.** The red line follows the mouse and returns to the clicked position.
  Near the left or right edge the timeline scrolls along; hold Space and drag to pan.
- **Role badges in the persona colour** on the speaker tracks and in the profile, read from
  `Persona.backgroundColor` (`color` in the study query; grey without one). The published query
  "Studie der Choreo" still has to return it as `color: backgroundColor`.
- **Leitfaden sidebar as a pearl chain**: green checks for finished blocks and questions, one
  scrollbar. The Panelroom preview shows the open question above the round and mirrors the
  portraits.

## 0.2.1 — 2026-11-11

- **`npm run update:plugin` works for every coding agent, not only Claude Code.** It finds each
  client that has the Agent Kit plugin and updates it: Claude Code through its CLI, GitHub Copilot
  in VS Code and Cursor by pulling their plugin clone. For Copilot CLI and Codex it prints the
  command to run. `npm run update:plugin -- --clients vscode` limits it to one client.

## 0.2.0 — 2026-11-01

- **Google Gemini keys work.** Set `LEANSCOPE_GOOGLE_API_KEY` in `.env` to run choreos on Gemini.
  The app sends it to the agent server as the `google` key and counts it as an LLM key on the home
  page. `npm run connect:claude` also stores it in the Agent Kit plugin (needs plugin 0.6.0+).
- **The Agent Kit plugin stays up to date.** `.claude/settings.json` sets `autoUpdate: true` on
  the `leanscope` marketplace, so Claude Code pulls new plugin versions on startup. To pull one
  right away, run the new `npm run update:plugin`.
  - **Existing forks:** run `npm run update:plugin` once, then `npm run connect:claude`, and start
    a new Claude Code session.

## 0.1.2 — 2026-10-31

- **The choreo guid moved to `.env`.** Set `LEANSCOPE_CHOREO_SCENARIO_GUID` in `.env` instead of
  `choreoScenarioGuid` in `src/environments/environment.ts`, so your choreo stays local and isn't
  committed. `npm start` and `npm run build` pass it in with the secrets.
  - **Update your `.env`:** add `LEANSCOPE_CHOREO_SCENARIO_GUID=<your choreo's _guid>`. Until then
    the home page lists it as missing.

## 0.1.1 — 2026-10-30

- **The question is no longer shown twice.** The answer form shows only the input; the question is
  the persona's last message in the conversation above it.
- **Your answers read as text.** The conversation unwraps the server's answer envelope
  (`kind` / `schema` / `data`) and shows just what you wrote; a picked choice shows its label.

## 0.1.0 — 2026-10-30

The first version of the template: fork it to build an Angular MVP on a LeanScope choreo.

- **Angular 22 app that runs a choreo.** `LeanScopeSessionService` creates a session on the
  LeanScope Agent Server, follows its event stream and answers its questions; the state is exposed
  as signals. The session page shows the conversation (`ls-transcript`) and a form for each
  question, built from the question's JSON Schema (`ls-pending-step-form`). The home page lists
  what's still missing in the setup.
- **The LeanScope Agent Kit is enabled for Claude Code.** `.claude/settings.json` enables
  `leanscope-agent-kit@leanscope`. Claude Code offers to install it when a session starts in the
  project, with its skills and the three LeanScope MCP servers.
- **A guided workflow for coding agents.** `AGENTS.md` (imported by `CLAUDE.md`) takes the agent
  from connecting to the first MVP screens: pick or model a choreo, test-run it, propose screens,
  build them under `src/app/features/`.
- **One place for your secrets: `.env`.** Copy `.env.example` to `.env` and fill it in; it uses
  the same names as the Agent Kit. `npm start` and `npm run build` hand the values to the app at
  build time. Saving `.env` while `npm start` runs restarts the dev server with the new values.
  `npm run connect:claude` stores the same values in the Agent Kit plugin's settings (OS keychain)
  for the MCP servers. No script ever prints a value.
  - **Development only:** the token and keys end up in the browser bundle. Don't deploy this setup.
- **Works with older Node too.** If the active Node.js is too old for Angular 22, the npm scripts
  use the newest suitable version installed with nvm.
- **CI** runs the tests and the build on every push and pull request, without secrets.
