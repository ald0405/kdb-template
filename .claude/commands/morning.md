Run a lightweight daily pulse check. Read-only — orient the PM for the day in under 20 lines.

## Usage

`/morning` — full pulse.
`/morning quiet` — skip Slack/Jira pulls, use wiki + Todos only (offline-ish start).

## Steps

### Step 1 — Load context

Read in this order:
- `kdb.config.md` — channels, Todos source, your name/IDs
- `wiki/index.md` — what exists
- Most recent file under `wiki/briefs/` — last week's headline + flags
- Most recent 5 entries in `wiki/log.md` — what KDB touched recently

### Step 2 — Pull today's signals

Unless `quiet` in arguments:
- **Todos** — query `todos_data_source` (Notion) for rows where Status = Todo, sorted by due date. Surface anything overdue or due today.
- **Slack** — scan `monitored_channels_for_people` for messages since yesterday 5pm that mention you (`your_slack_user_id`) or raise a decision. Skip noise.
- **Jira** — `searchJiraIssuesUsingJql` for issues assigned to you in the active sprint, status not Done.

If a source isn't connected, note it in one line and move on. Never invent activity.

### Step 3 — Output the pulse

```
*MORNING PULSE — YYYY-MM-DD*

*CARRIED FROM LAST BRIEF*
{1 line: last week's headline or open flag still live}

*NEEDS YOU TODAY*
{2-4 bullets: overdue/due Todos, decisions waited on, Slack threads to answer}

*IN FLIGHT*
{1-2 lines: your active Jira / initiative phase}

*SUGGESTED FIRST MOVE*
{One concrete thing to start with. Be direct.}
```

Keep under 20 lines. This is orientation, not a report.

### Step 4 — Offer follow-ups

- "Run `/sweep-slack` to capture yesterday's commitments as Todos?"
- "Run `/data` to pull a metric you're watching?"

## Rules

- Read-only. Never post, never write to the wiki — `/morning` orients, it doesn't change state.
- Read `kdb.config.md` first — always.
- Never invent metrics or messages. If a source is empty or disconnected, say so.
