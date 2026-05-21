Sweep Slack for commitments you made in the last 24 hours and propose adding them as Todos.

## What this does

Detects commitment language in your outbound Slack messages (DMs + threads), dedupes against existing Todos, and proposes a confirm-then-file list. Daily-cadence sweep.

## Steps

### Step 1 — Read config

Read `kdb.config.md`. Extract:
- `todos_data_source`
- `monitored_channels_for_people` (channel scope)
- `your_slack_user_id` (or resolve via Slack search using `your_name`)
- `leadership_names` (used for urgency default)

### Step 2 — Pull your outbound messages (last 24h)

Search Slack for messages authored by you in the last 24 hours across:
- All DMs (1:1 and group)
- Threads in monitored channels where you posted
- Any thread where you replied

Field set per message: text, channel/DM name, thread ts, permalink, recipients (for DMs).

If Slack MCP not connected: output `Slack not connected. Skipping.` and exit.

### Step 3 — Detect commitments

For each message, scan for commitment patterns:

**Strong signals** (keep):
- "I'll [verb]..." / "I will [verb]..."
- "Let me [verb]..."
- "I'll get back to you" / "I'll loop you in"
- "I'll send" / "I'll share" / "I'll write" / "I'll draft" / "I'll book"
- "Will do by [date]" / "by [day]"
- "I can [verb] this [timeframe]"
- "Owner: me" / "I'll own"

**Weak / drop**:
- "I'll think about it" (vague)
- "I'll see" (non-commitment)
- Past tense ("I sent", "I did") — already done
- Conditionals ("if X then I'll Y") — too soft

For each kept commitment, extract:
- `Task` — imperative form (≤80 chars)
- `recipient` — who you promised it to (DM partner or thread participants)
- `permalink` — Slack message link
- `due` — explicit date if stated, else null

### Step 4 — Dedupe against existing Todos

Same logic as `/sweep-meetings`:
- Query Todos data source for open rows
- Token-set overlap ≥ 70% OR same Slack permalink in Notes → flag as duplicate, drop
- If matches a Parked row → mark as `[REVIVE?]`

### Step 5 — Present proposal

```
SWEEP — Slack Commitments (last 24h)
Found N new candidate actions, M duplicates skipped

NEW
1. [Task title]
   Promised to: [recipient]
   Source: [channel or DM] · [permalink]
   Due: [date or none]
   Suggested: U=[Y/N], I=[Y/N]

REVIVE
2. [Task] — exists as Parked

Reply with numbers to file ("1, 3" / "all" / "none").
```

`Suggested U/I` defaults: U=Y if recipient is in `leadership_names` OR explicit timeframe within 3 days. Otherwise U=N. I=Y by default.

### Step 6 — Wait for confirmation

No auto-filing.

### Step 7 — File confirmed items

For each confirmed:
- New page in Todos with:
  - `Task`: title
  - `Status`: "Todo"
  - `Source`: "Slack"
  - `Urgent` / `Important`: per suggestion or override
  - `date:Due Date:start`: due if present
  - `Notes`: `Promised to [recipient] — [permalink]`

REVIVE: update Parked row's Status to "Todo".

### Step 8 — Confirm

```
Filed: [N]. Skipped: [M].
Run /matrix to refresh.
```

## Notes

- Outbound only. Inbound asks come via `/sweep-meetings` or manual capture.
- 24h window fixed. Going further back risks noise.
- Group DMs counted once per commitment, not per recipient.
