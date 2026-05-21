Sweep Notion meetings DB for actions you own filed in the last 24 hours and propose adding them to the Work Hub Todos DB.

## What this does

Reads recent meetings from Notion, extracts action items owned by you, dedupes against existing Todos, and proposes a confirm-then-file list. Designed for daily use.

## Steps

### Step 1 — Read config

Read `kdb.config.md`. Extract:
- `meetings_db` URL (Notion meetings database)
- `todos_data_source` URL (Notion Todos data source)
- `work_hub` URL
- `your_name` and `your_initials` (used to match action ownership)

### Step 2 — Pull recent meetings

Query the meetings_db for pages where `createdTime` (or `Last edited time` if available) is within the last 24 hours.

If no meetings updated in 24h: output `No meetings updated in last 24h. Nothing to sweep.` and exit.

### Step 3 — Extract candidate actions

For each meeting page:
- Fetch full page content
- Look for action items / commitments owned by you. Patterns to match:
  - Bullet/numbered lists under headings like "Actions", "Action items", "Next steps", "Follow-ups", "TODOs"
  - Inline mentions: `@{your_name} to ...`, `{your_name} will ...`, `{your_name}: ...`, `{your_initials} to ...`
  - Any commitment verb tied to you as owner (send, write, draft, follow up, get, share, file, review, schedule, book, sign off)
- For each candidate, capture:
  - `Task` — short imperative (≤80 chars)
  - `due` — explicit due date if stated, else null
  - `meeting_url` — source page URL
  - `meeting_title` — for context

If a candidate is ambiguous (no clear owner, vague verb), drop it. Bias toward fewer high-quality items.

### Step 4 — Dedupe against existing Todos

Query Todos data source for current open rows (Status IN 'Todo','In Progress','Parked' OR NULL).

For each candidate:
- Compare candidate Task title against existing Todo Task titles using fuzzy match (lowercase, strip punctuation, ignore stopwords). Flag as duplicate if:
  - Token-set overlap ≥ 70%, OR
  - Same `meeting_url` already referenced in any existing Todo's Notes field
- Drop duplicates from candidate list
- If a candidate matches an existing Todo with Status=Parked, flag it as `[REVIVE?]` instead of dropping

### Step 5 — Present proposal

Output a numbered list:

```
SWEEP — Notion Meetings (last 24h)
Found N new candidate actions, M duplicates skipped, K parked candidates

NEW
1. [Task title]
   Source: [Meeting title] · [URL]
   Due: [date or none]
   Suggested: U=[Y/N], I=[Y/N]

REVIVE
2. [Task title] — already exists as Parked
   Source: [Meeting title]

(end)

Reply with numbers to file (e.g. "1, 3, 4") or "all" or "none".
```

For `Suggested U/I`: default to U=N, I=Y unless task has explicit deadline within 7 days (then U=Y, I=Y) or is purely admin (then U=N, I=N).

### Step 6 — Wait for user confirmation

Do NOT auto-file. Wait for explicit reply naming which numbers (or "all" / "none").

### Step 7 — File confirmed items

For each confirmed item:
- Create a new page in Todos data source with:
  - `Task`: title
  - `Status`: "Todo"
  - `Source`: "Meeting"
  - `Urgent`: __YES__ or __NO__ per suggestion (or per user override if specified)
  - `Important`: same
  - `date:Due Date:start`: due date if present, else null
  - `Notes`: `From: [Meeting title] — [URL]`

For REVIVE items: update existing Parked row's Status to "Todo" instead of creating new.

### Step 8 — Output confirmation

```
Filed: [N] new, [M] revived. Skipped: [K].
Run /matrix to see updated quadrants.
```

## Notes

- 24h window is fixed. Run a wider sweep manually if needed.
- Meeting actions owned by other people are not surfaced — this command is owner-scoped.
- If Notion API rate-limits, sweep narrows to last 12h and reports the truncation.
