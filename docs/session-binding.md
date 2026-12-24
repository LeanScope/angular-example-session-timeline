# The session binding

An app that shows a LeanScope session has two places that can disagree: the screen (a tab, a
player, a picked item) and the session (the choreo it runs, the answers it holds). The session
binding keeps them together, with one rule: **the session is the single source of truth.**

It lives in `@leanscope/app-kit-angular/binding` and is generic: every app built on this template uses
the same mechanism. An app only declares which of its screens stands for which choreo, and which
of its values stands for which answer.

## Two kinds of bound things

| | Bound to | Examples | Question it answers |
|---|---|---|---|
| **Area** | a choreo | a tab, a player, a panel | Where is the session? |
| **Slot** | a field key (a facet's `key`) | a picked item, a text box, a drop zone | What does the session hold? |

The root choreo (a hub) is the area `home`. Each task the hub enters (an epic) is an area of its
own, named by the choreo's ref: its `customId`, else its guid.

## Declare them once

```ts
@Component({
  providers: [
    provideSessionBinding({
      areas: {
        browse: 'pick-recording',
        play: 'play-recording',
        analysis: 'ask-recording',
      },
      slots: {
        recording: { key: 'selectedRecording', askedIn: 'browse' },
        question: { key: 'message', askedIn: 'analysis', host: false },
        brief: { key: 'brief', host: false },
      },
    }),
  ],
})
export class MyPage {
  protected readonly binding = inject(LeanScopeSessionBinding);
}
```

- `session`: a function returning the `LeanScopeSessionService` to bind, when it is not the root
  one (`session: () => inject(MyService).session`).
- `askedIn`: the area whose choreo asks for the slot. Setting the slot then takes the session
  there first. The key only counts while that area runs, because another choreo may use the same
  key for something else.
- `host: false`: a chat widget on the same session may answer this key too. All other slot keys
  are reported to the widget as answered by the page (`binding.hostSlots()`).

The recordings app's table is `src/app/features/discussion/state/session-areas.ts`.

## Two positions

- **`sessionArea()`**: where the session really is. It comes from the server's `choreo` event and
  nothing else. The app cannot set it.
- **`screenArea()`**: which area the screen shows. It equals `sessionArea()`, except for the
  short time after a click, while the session is on its way: then it already names the area
  clicked.

Bind what you show to `screenArea()`, and whether input is allowed to `sync()`.

| Moment | `sessionArea()` | `screenArea()` | `sync()` |
|---|---|---|---|
| before the click | `analysis` | `analysis` | `in-sync` |
| right after a click on "home" | `analysis` | `home` | `syncing` |
| the session arrived | `home` | `home` | `in-sync` |
| or: the session did not follow | `analysis` | `analysis` | `stuck` |

When the move starts elsewhere (the support widget answers the session), nothing was clicked:
`sessionArea()` changes, `screenArea()` is the same value at the same instant, and the screen
follows.

## What a screen uses

| API | Meaning |
|---|---|
| `binding.area(id).active()` | the screen shows this area |
| `binding.area(id).running()` | the session runs this area's choreo |
| `binding.area(id).entering()` | asked for, the session is not there yet |
| `binding.area(id).available()`, `.unavailableBecause()` | the server's word on the way there |
| `binding.area(id).enter()`, `.leave()` | make it (or `home`) the destination |
| `binding.slot(id).value()` | the value on its way, else what the session holds |
| `binding.slot(id).ask()`, `.asked()` | how the session asks for it right now |
| `binding.slot(id).pending()` | a value set here is on its way |
| `binding.slot(id).set(value, encode?)` | give the session the value |
| `binding.goTo({ area, values })` | one destination, with values to hand over there |
| `binding.sync()`, `syncing()`, `settling()` | `in-sync`, `syncing` or `stuck`; `settling`: handed over, the session works on it |
| `binding.stuck()`, `retry()`, `dismiss()` | a destination the session did not get to |
| `binding.understood()` | the pending question is one the binding answers |
| `binding.hostSlots()` | the keys the page answers, for the support widget |

`set()` and `enter()` return a promise of what became of them: `taken`, `refused` (see
`stuck()`), `replaced` by a later destination, or `dropped` because the session is over.

Two ready-made pieces in `@leanscope/app-kit-angular/ui`:

```html
<nav>
  <button lsArea="home" [lsAreaAlso]="['browse', 'play']">Discussion</button>
  <button lsArea="analysis">Analysis</button>
</nav>
<ls-sync-notice retryLabel="Try again" />
```

`lsArea` marks the control (`aria-current`, `aria-busy`, `aria-disabled` with what is missing as
its `title`) and enters the area on a click. `<ls-sync-notice>` says where the session still is
when it did not follow; pass `[message]` for your own wording and style its host like your other
notices.

## The rules

1. **Read:** what the screen shows is derived from session frames only: the area from `choreo`,
   a slot's value from what the session holds (`answers`), what can be answered from the pending
   question.
2. **Write:** a control never answers the session itself. It names a destination or sets a slot.
3. **One destination** at a time; the last one asked for wins. While `syncing`, take no input
   for the destination.
4. **Never dropped silently:** when the session does not get there, `stuck()` says where it
   still is, and the screen is back there.
5. **No guessing:** which option enters which choreo, and why one is closed, is the server's word
   (`x-choreo`, `x-disabledBy` on the option). Titles are never read.

## How the session gets there

The binding tries two ways, in this order:

1. **The move route** (agent server 0.211.0): `POST {controllerUrl}/choreo` moves the session
   from any question: the server drops the open question, returns to the hub and takes the
   hub's option without asking. While the session works, the move waits for its next question.
   The route only takes the request; the `choreo` event is what says that the session arrived.
2. **Answering** (any server): it leaves the running task with its `back` facet, then answers
   the hub's choice with the option that names the choreo, then hands over the values. One
   answer per question the session asks; while the session works, it waits.

It gives up, and says so, when the session asks something that offers no way there (after 5 s),
when the hub shows the way as closed (a precondition is open; the server is then not asked at
all), when an answer or the move is refused, or after 6 answers. An answer the server refuses
because another question is pending by now (`X-Submission-Step`, 409 `step-changed`) is no failure:
someone else moved the session, and the binding goes on from what it asks now. A slot without `askedIn` is not walked to: its value is held until the session asks.

**An address is a destination too.** A resumed session continues in its last task, whatever
`choreo=` the address named. When that names another choreo, the session service keeps it
(`addressChoreo`) and the binding goes to its area once, exactly as for a click: shown while on
its way, said when the session does not follow. A choreo that is no area of the app is logged
and not followed.

## What the choreos must offer

- A hub offers its tasks as the options of a need choice. From 0.210.0 on, each option names its
  choreo; nothing to author for that.
- **Every question a task asks carries `back`**: as its own `back` facet, or as the form of an
  option of the task's choice. Without the move route this is the only way out of a task.
- An option that needs an earlier answer states it as a 🚦 Precondition. The binding shows the
  control as closed and names what is missing.

## Older servers

Against an agent server older than 0.210.0, options name no choreo and there is no `answers`
event. The binding then reads values from the answers in the session's steps (not undo-aware),
and an area may state a `legacyTitle` pattern for its option's title:

```ts
areas: { analysis: { choreo: 'ask-recording', legacyTitle: /befrag/i } }
```

A task's own choice has the same gap on a server older than 0.211.0: "Frage stellen" or "Zurück
zur Übersicht" arrive as two options without a form, so nothing says which one takes a question
and which one leaves. (From 0.211.0 on each option carries the form of its need, and the binding
reads that.) For the older servers a slot may state how its option is titled, and the binding
how the way out is:

```ts
slots: { question: { key: 'message', askedIn: 'analysis', legacyTitle: /frage/i } },
leaveLegacyTitle: /zurück|übersicht/i,
```

The binding then picks that option and hands the value over when the task asks for it next. Both
are read only inside the task, and only while no option of the choice names a form or a choreo.

All of this is deprecated and logged once when used. Areas are tried in the order declared, so put the
more specific pattern first. Remove the patterns once every server the app meets is 0.210.0 or
newer.
