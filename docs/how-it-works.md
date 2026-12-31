# How warm-compact works

The details behind the [README](../README.md): when the timer runs, what is
skipped, which sessions count, what is kept.

## The timer

- **The count starts at the last model request.** The mod measures time from
  the start of the last model request of the main loop.
- **Compaction.** After `idleMinutes` of silence, if the context is at least
  `minTokens`, the session is compacted.
- **Cold cache is skipped.** If the timer fires later than `cutoffMinutes`
  after the last request (for example the computer was asleep), the cache is
  already cold and the mod does nothing.
- **A used-up limit is skipped.** While a usage-limit window stands at 100%
  and has not reset, the mod does not compact, by hand or not: the summary
  request would be refused until the reset, or billed as extra usage if that
  is on. A session that waits for the reset is left as it is.
- **Subagents.** While subagents run, the timer skips; `/warm-compact now`
  compacts anyway.
- **Cancelling.** Any new turn, `/clear`, or a compaction done by someone else
  cancels the timer.
- **Reload.** A plugin reload arms the timer again for the time that is left.
  The main loop's last request is kept in the session state too, so a reload
  that lands as a turn ends (the desktop app reloads every session when any
  plugin is installed, and holds the reload until the turn ends) still arms
  from it.
- **A growing context.** At the end of a turn the mod suggests compacting
  once the context passes `suggestTokens` (one line in the session), and more
  loudly past `urgeTokens` (a line and a toast), again every 100k tokens of
  growth. It only suggests: when to compact is yours. A compaction starts the
  count over; an app restart may show the current level once more. A turn
  that ends past `idleMinutes` but before `cutoffMinutes` (a removed question
  card, say) gets no hint: the mod compacts it at once.
- **Restart.** The armed timer is kept in the plugin store too, so a new
  process (the app restarted, the computer rebooted) arms it again while the
  cache is warm; later than the cutoff it logs a skip
  (`late: the process ended before the timer fired`) instead of nothing.
- **Two ways to compact.** In the desktop app (an SDK session) the direct call
  is refused, so the mod runs `/compact` as a queued command. The session shows
  it with a short label (`/compact warm-compact: automatic at 14:52, ...`); the
  summarizer gets the full instructions in its place. In a terminal the mod
  calls the compaction directly.
- **Read stays read.** The desktop app marks a session unread at the end of
  every command it does not have on the screen, `/compact` too, and a session
  whose last answer ended on a question then shows as waiting for an answer
  again. The mod looks at the mark before compacting, and if the session was
  read and turned unread by the compaction, marks it read again a few seconds
  after. One that was unread or waiting for you already is left alone.
  This needs the app's own session tools: a session run by the Remote Control
  server has none, and its mark is left as it is.
- **Your message wins.** If a turn runs or someone else compacts before the
  queued `/compact` starts, the mod drops its compaction: the cache is warm
  again or the context is small already.
  The same happens when a queued message (a finished background task, another
  session) starts a turn just as a question card is removed: the session is not
  compacted then, and the end of that turn starts the timer again.
- **A question left unanswered.** A question card (`AskUserQuestion`) keeps
  the turn open until you answer it, so no turn end starts the count. When
  the model puts one up, a line in the session shows the time it will be
  removed; if it is still unanswered then, the mod removes it and compacts,
  with the same checks as above. A card stays up at least 5 minutes: one that
  appears late, behind a long tool of the same answer, is removed 5 minutes
  after it appeared, or not watched at all when that leaves less than a minute
  before `cutoffMinutes`, since the compaction must start before it.
  While another tool of the same turn still runs, the card stays, since ending
  the turn would stop that tool too. The question goes into the summary in
  full (header, options with their descriptions, one or several answers) as
  an open question, and into a line in the session. Once the session is
  compacted, the mod asks the model to put the question up again, so the card
  is there when you come back; a message answers it too. That card stays up
  until you answer it, even if the context is still over `minTokens`. If the
  compaction fails, or your message or a queued one starts a turn first, the
  mod does not ask again.
  To the model, the removed card reads as a tool call that did not complete.
  A card answered in time is left as it was, and so is a question another
  plugin asks.

## Which sessions it works in

It works in sessions that are drawn somewhere: the Code tab of the Claude
desktop app, an interactive terminal session, a connected client, or a session
run by the Remote Control server (`claude remote-control`), which lists no
surface but is driven from the app or the phone. On macOS a session of the
desktop app counts even before it is opened: one started by another session,
or from the phone over the app's Remote Control; the mod finds the app's own
record of that session. Headless runs (`claude -p`, SDK scripts, bots without
a surface) are never touched, a `claude -p` started from a desktop session
included (unless it resumes that same session without `--fork-session`).

What follows from this:

- A session is compacted only after some surface has shown it once, or when
  it runs under the Remote Control server, or the macOS desktop app keeps a
  record of it: a run that never drew is taken for a headless one. Opening it
  at any moment counts, and what was left while it was hidden catches up then: the timer
  for the time left, the watch on an open card. Opened after `idleMinutes`
  but before `cutoffMinutes`, it is compacted at once. A hidden session
  keeps the mark through a plugin reload, but not through a restart of the
  app or a new conversation in it: a timer armed before the restart still
  fires, but later turns arm nothing until you open the session again
  (a session of the macOS desktop app is found by its record at the next turn).
  A plugin reload forgets the last request of a session never shown: opened
  after the reload, it is compacted only after its next turn.
- Only a question card of the main loop is removed, not one a subagent asks.
  A plugin reload while a card is open drops its watch: that card waits for
  your answer, as it did before 0.3.1. Since 0.3.3 this holds for a desktop
  session not opened yet too: a card in a side session you never looked at is
  removed and its question kept in the summary.

## Summary files

Each summary the mod produces is also saved as a Markdown file under
`~/.claude/plugins/data/warm-compact/summaries/` (or under
`$CLAUDE_CONFIG_DIR` when it is set), named by time and session id. The log
line names the file.

Claude can preserve recent messages verbatim after the summary in the
conversation. The Markdown file contains only the summary. For example, it may
list a report as the next step while the following message already contains
the report. When checking for lost information or handing work to a new
session, read the summary together with those messages.

The mod keeps the files on your machine indefinitely. A summary takes
10-30 KB, so even daily compactions add only some megabytes a year; delete
old files by hand if you like. The first line of each file is an HTML comment
with the session, time and sizes. If the file cannot be written within five
seconds, the compaction stands and only the file is missing.

## Journal

The mod writes one line to the transcript for every decision (compacted or
skipped, and why). It also keeps the last 500 records in the plugin store
under the key `log`:

```json
{ "sessionId": "", "at": "", "outcome": "", "reason": "", "manual": false,
  "idleMinutes": 0, "tokensBefore": 0, "tokensAfter": 0, "cacheShare": 0,
  "summaryInput": 0, "summaryOutput": 0 }
```

A record with `outcome: "noted"` marks a quiet exit that left the session
without a timer where one was expected: a turn of the main loop that started
before the previous one ended, a turn that ended without arming the timer, a
timer that found a turn or another compaction under way, a question card left
up at its time (the cache was cold, a used-up limit, running agents, another
tool of the turn still running, or the turn could not be ended). With a context of
`minTokens` or more it also marks a turn end in a session no surface has drawn
(a headless run, or a hidden session taken for one), a turn end with no model
request seen since the module loaded, a reload that found no timer to pick
up, and a timer that never fired (seen at the next turn: a plugin reload can
drop it). A context that reads under `minTokens` while the last request read
more is noted too, and so is a mark of the desktop app cleared after the
compaction. These go to the store alone, with no line in the
transcript; the same one is kept once until a timer is armed again, and not
twice in a row for a session. The expected exits are not recorded: a context
under `minTokens`, the mod off in the session.
