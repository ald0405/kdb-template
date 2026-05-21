---
description: Pull errored LangSmith runs, categorise, recommend Jira bug tickets with per-ticket approval. Pass days as arg (default 7). First run use 30.
argument-hint: "[days]"
---

# Error triage workflow

You are running the `/error-triage` slash command. Goal: pull errored runs from LangSmith for the given window, reason from real sample traces (not assumptions), and create or update Jira bugs with explicit per-ticket approval.

Read `kdb.config.md` first — it should declare `langsmith_project`, `jira_project`, `jira_epic_key` (parent epic for bugs), `jira_default_assignee`, and any sprint/decision wiki paths to load as context.

## Step 1 — Confirm window

If `$ARGUMENTS` is empty → default to 7 days. If set, parse as integer. State the window before running.

## Step 2 — Pull data

Run the extraction script via `uv` (PEP 723 inline deps — no venv needed):

```bash
uv run scripts/error-triage/pull_errors.py --days {N} --output scripts/error-triage/output/$(date +%Y-%m-%d).json
```

If `uv` is missing → tell the user to `brew install uv`. Do not fall back to pip/venv silently.

## Step 3 — Read context

Read fresh before reasoning:
- Current sprint / cycle scope file (from `kdb.config.md`)
- `knowledge/team.md` — assignees and availability
- Most recent prior report in `wiki/telemetry/` (if any) for WoW comparison
- Any decision docs in `wiki/decisions/` relevant to the system surfaces involved

## Step 4 — Reason from samples, not class names

For each error class in the JSON:

1. **Read the sample traces.** Don't infer root cause from the class name alone. The samples show the actual input + error string + (via trace URL) the full LangSmith trace.
2. **Form a hypothesis.** Label confidence: `High` / `Medium` / `Low / needs trace inspection`.
3. **Be careful with cancellation-style errors** (e.g. gRPC 499 CANCELLED). Do not assume user-drop. Possible causes: upstream deadline, internal asyncio cancellation, streaming connection drop, gateway timeout. Flag for human classification — leave as observation, do not auto-ticket unless count is high and a clear pattern emerges from samples.

## Step 5 — Dedup against open Jira

For each class likely to need a ticket, search via Atlassian MCP:

```
project = {jira_project} AND parent = {jira_epic_key} AND labels = "ai-error-triage" AND statusCategory != Done AND text ~ "<class key tokens>"
```

If match exists → draft a **comment** with new count, window, and sample trace URLs.
If no open match but recently closed match → draft new ticket flagged as **regression**, link prior key.
Otherwise → draft new ticket.

## Step 6 — Per-ticket approval

For each draft, show the user in chat:

```
[i/N] {class_key} — {count} occurrences
Action: {NEW BUG | COMMENT on KEY | REGRESSION link KEY}
Title: …
Parent: {jira_epic_key}
Assignee: {jira_default_assignee} (confirm)
Labels: tech-debt, ai-error-triage
Priority hint: {High|Medium|Low} based on sprint context
Hypothesis (confidence: …): …
Samples: trace URLs
[y]es / [e]dit / [s]kip ?
```

Wait for explicit `y`, `e`, or `s` for each.

- `y` → create via Jira MCP. Capture returned key.
- `e` → ask what to change, redraft, ask again.
- `s` → record as skipped in the report.

## Step 7 — Write report

After all classes handled, write `wiki/telemetry/YYYY-MM-DD-errors.md`:

```yaml
---
run_date: YYYY-MM-DD
window_days: N
project: {langsmith_project}
total_errors: …
category_count: …
tickets_created: [KEY-…]
tickets_commented: [KEY-…]
classes_skipped: […]
---
```

Then a section per class: count, first/last seen, hypothesis + confidence, sample input previews + trace URLs, WoW delta if prior report exists, action taken (ticket key or "skipped — reason").

Append a one-line entry to `wiki/log.md`.

## Hard rules

- **Never auto-create or auto-comment.** Every Jira write needs an explicit `y` for that specific ticket.
- **Surface cancellation-style errors** as their own class until a pattern is confirmed from samples.
- **Hypotheses are labelled.** Tickets say "Pattern suggests X — engineer to confirm" not "X is the root cause."
- **Default assignee is not the final word.** If samples point clearly to another area owner, flag for re-assignment in the preview.

$ARGUMENTS
