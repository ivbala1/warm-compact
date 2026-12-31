# warm-compact

A mod for Claude Code. When you leave a large session idle, it compacts the
session a few minutes before the one-hour prompt cache expires. Your next
message then starts from a short summary instead of writing the whole
conversation to the cache again at twice the input price.

![Context size while a session is idle. It stays at 207k tokens until minute 52, when warm-compact compacts it to 20k tokens. The prompt cache expires at minute 60: without compaction, the next message caches 207k tokens again at twice the input price. Below is the line the mod writes in the session: compacted at 19:43 after 52 min idle, 207k tokens to 20k, 99% of the summary input read from cache, summary saved to a file.](assets/timeline.png)

The summary itself is cheap: it reads the conversation from the warm cache, at a
tenth of the input price. If you never come back to the session, it was made for
nothing. The numbers are from one real compaction.

## Do you need it?

Claude Code already compacts idle sessions of 200K tokens and more on its own
([`idleCompaction`](https://code.claude.com/docs/en/settings-reference#idlecompaction),
in the terminal since 2.1.299, in VS Code and the desktop app since 2.1.314; it
needs auto-compaction and the one-hour cache). **If you only want to save usage,
that is enough.** For smaller sessions, or a model with a 200K window, lower its
threshold with
[`CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS`](https://code.claude.com/docs/en/settings-reference#change-the-idle-compaction-threshold).

The mod is for you if:

- **you want a summary you can work from and check**: it is written for
  continuing the work, and each one is saved to a file;
- **you leave question cards unanswered**: an open card does not keep the
  session from being compacted, and once it is compacted the question is asked again;
- **you run `claude remote-control`**, which the built-in one is not documented
  to cover.

## Install

In a terminal session:

```
/plugin install warm-compact --marketplace ivbala1/warm-compact
```

Answer `y` to add the marketplace and pick the user scope. New sessions get
the mod on their own; in a session that is already open, send
`/reload-plugins`, then `/warm-compact status` to see it loaded.

**You need the one-hour prompt cache.** A Claude subscription has it by default
within the plan's usage. With an API key, Bedrock or another cloud provider the
cache lives five minutes unless you set
[`"promptCacheTtl": "1h"`](https://code.claude.com/docs/en/prompt-caching#choose-the-ttl-yourself).
The mod does not check this: on a five-minute cache it would cost more than it
saves, so do not install it there.

## What a summary looks like

An invented example, shortened. Real ones take 10-30 KB:

```markdown
This compaction ran automatically at 14:52, after 52 minutes without a model
request, before the one-hour prompt cache expired.

**Goal.** Move the invoice export from cron to a queue, no lost invoices.

**Done.** `src/export/worker.ts` reads the queue; 41 of 41 tests pass; commit
`3f9c2ab` on branch `export-queue`, not pushed.

**Next step.** Add the retry limit in `src/export/worker.ts:88`, then run
`npm run test:export`.

**Decided by the user.** Three retries, then a message to the team: "a silent
loss is worse than a noisy failure". Pushing was not approved yet.

**Rejected.** A database table as the queue: two workers took the same row.

**Open question to the user.** "Keep the cron job for a week as a fallback?"
Options: "Yes, one week"; "No, remove it now".

**Not verified.** The behaviour when the queue is down.
```

The mod asks for exact paths, commands, commits and numbers, and for decisions
with their reasons. Your own `noteHint` is added to the request. The files are
in `~/.claude/plugins/data/warm-compact/summaries/`, stay on your machine and
are never deleted by the mod ([more](docs/how-it-works.md#summary-files)).

Claude may keep the latest messages separately in the conversation. The
saved file contains only the summary. Before handing it to another session,
check the last few messages for work already done or questions already answered.

## Commands

| Command | Effect |
| --- | --- |
| `/warm-compact status` | Version, session and state |
| `/warm-compact now` | Compact at once, ignoring idle time and size; refused while a turn runs, skipped while the usage limit is used up |
| `/warm-compact off` | Turn the mod off in this session |
| `/warm-compact on` | Turn it back on in this session |

`off` and `on` apply to the current session only.

## Settings

Set them with `/plugin configure warm-compact@warm-compact`, or in
`settings.json`; unset options keep the defaults below:

```json
{
  "pluginConfigs": {
    "warm-compact@warm-compact": {
      "options": { "idleMinutes": 52, "cutoffMinutes": 57, "minTokens": 125000, "language": "en", "noteHint": "" }
    }
  }
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `idleMinutes` | 52 | Minutes after the last model request before compaction; keep it a few minutes under the one-hour cache |
| `cutoffMinutes` | 57 | A timer that fires later than this after the last request skips, because the cache is cold already |
| `minTokens` | 125000 | Context size below which a cold re-read is cheap and the session is left as it is |
| `suggestTokens` | 400000 | Context size from which a finished turn suggests compacting, once |
| `urgeTokens` | 600000 | Context size from which the suggestion is louder and comes again every 100k tokens |
| `language` | `en` | `en` or `ru`: the mod's messages and its instructions to the summary |
| `noteHint` | empty | Extra text added to the summary instructions, for example what else to keep |

Before 0.4.0 `minTokens` was 200000 by default; set it to keep the old behaviour.

## Compared with the built-in idle compaction

| | Built-in | warm-compact |
| --- | --- | --- |
| Context size | from 200K; down to 100K with `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS` | from 125K, adjustable to any size |
| When, in a terminal | about 54 minutes after the last request | 52 minutes, adjustable |
| When, in VS Code and the desktop app | prepares a summary, uses it on your next message only if the cache has expired | 52 minutes, whether you come back or not |
| Summary | the usual one | written for continuing the work, saved to a file |
| Open question card | not documented | removed, kept in the summary, asked again after the compaction |
| Per session | not documented | `/warm-compact now`, `off`, `on` |

The built-in one has a real advantage in VS Code and the desktop app: come back
at minute 55 and your conversation is still whole. With the mod it is already a
summary.

Both may be on: the mod fires first and leaves a context under the built-in
threshold. If you want only the mod, set `"idleCompaction": false`; that also
turns off the automatic summary when you resume an old session.

## Limits

- The computer has to be awake and the app or terminal session open: the mod
  does not start a closed app, and a timer that fires after the cache went cold
  does nothing.
- A summary is not perfect: details not written into it may be lost, as with
  any compaction.
- Headless runs (`claude -p`, SDK scripts, bots, other apps built on the SDK)
  are left alone. A session counts once it has been shown somewhere; the
  [details](docs/how-it-works.md#which-sessions-it-works-in) cover hidden
  sessions, reloads and restarts.
- While subagents run, the timer skips (`/warm-compact now` does not). While a
  usage limit is used up, both do.
- Only question cards of the main conversation are removed, not those of a
  subagent.

How the timer, reloads, question cards and the journal work:
[docs/how-it-works.md](docs/how-it-works.md).

## Development

Tested on Claude Code 2.1.308 through 2.1.358.

```
claude plugin validate --strict .
claude plugin test .
```

MIT License.
