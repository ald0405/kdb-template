---
description: Pull human-reviewed LangSmith traces (default 7d), classify against your evaluation framework, draft Jira behaviour tickets with per-ticket approval. Pass days as arg.
argument-hint: "[days]"
---

# LangSmith feedback review workflow

You are running the `/langsmith-feedback-review` slash command. Goal: pull human-reviewed runs from LangSmith for the given window, classify against your evaluation framework + failure pattern slugs, surface clusters, and draft Jira tickets for the behaviour-improvement backlog with explicit per-ticket approval.

This is the qualitative counterpart to `/error-triage`. That command handles engineering errors; this one handles reviewer-noted behaviour quality.

Read `kdb.config.md` first — it should declare `langsmith_project`, `jira_project`, `jira_feedback_epic_key` (parent epic for behaviour tickets), and the path to your evaluation framework file (default: `scripts/langsmith-feedback-review/framework.md`).

## Step 1 — Confirm window

If `$ARGUMENTS` is empty → default to **7 days**. If set, parse as integer. State the window before running.

If no prior report exists, run a 60-day baseline first.

## Step 2 — Pull data

```bash
uv run scripts/langsmith-feedback-review/pull_feedback.py \
  --days {N} \
  --notes-only \
  --output scripts/langsmith-feedback-review/output/$(date +%Y-%m-%d)-{N}d.json
```

If `uv` is missing → tell the user to `brew install uv`. Do not fall back to pip/venv silently.

`--notes-only` filters to runs with at least one feedback record carrying a non-empty `comment`. The note is the highest-value signal; label-only traces go in a lower-priority queue.

## Step 3 — Read context

Read fresh before reasoning:
- `scripts/langsmith-feedback-review/framework.md` — your evaluation framework (dimensions, pattern slugs, severity rubric)
- Most recent prior report in `wiki/langsmith-feedback/` for WoW comparison
- Current cycle scope / initiative doc
- `knowledge/team.md` — assignees and availability

## Step 4 — Classify

Run the classifier (uses prompt caching on `framework.md`):

```bash
uv run scripts/langsmith-feedback-review/classify_feedback.py \
  --input scripts/langsmith-feedback-review/output/$(date +%Y-%m-%d)-{N}d.json \
  --output scripts/langsmith-feedback-review/output/$(date +%Y-%m-%d)-{N}d-classified.json
```

Requires `ANTHROPIC_API_KEY` in `.env`. If absent, fall back to spawning parallel subagents (one per ~100-sample slice) — but instruct them to use LLM reasoning per sample, not regex/keyword heuristics. Heuristic classification consistently underclassifies; flag this risk and prefer the SDK path when available.

Output schema is whatever `framework.md` declares — typically dimensions, pattern slugs, severity, intervention_type, replacement_terms, summary, confidence, note_quality.

## Step 5 — Cluster + draft tickets

Aggregate by (pattern, intervention_type). For each cluster with **N ≥ 3 in the window** OR **any single trace with severity=critical**, draft one Jira ticket.

**Dedup against open Jira:**
```
project = {jira_project} AND parent = {jira_feedback_epic_key} AND labels = "ai-langsmith-feedback-review" AND statusCategory != Done AND text ~ "<pattern-slug>"
```

If open match → draft a **comment** with new count, window, sample traces.
If recently closed match → draft new ticket as **regression**, link prior key.
Otherwise → draft new ticket.

**Critical unsafe traces:** surface individually, not clustered. One ticket per critical trace with the verbatim note + trace URL.

## Step 6 — Per-ticket approval

For each draft, show in chat:

```
[i/N] {pattern-slug} — {count} occurrences · {severity}
Action: {NEW TICKET | COMMENT on KEY | REGRESSION link KEY}
Title: …
Parent: {jira_feedback_epic_key}
Assignee: TBC (suggest based on intervention_type)
Labels: ai-langsmith-feedback-review, pattern-{slug}, intervention-{type}
Severity hint: {critical|high|medium|low}
Pattern summary: …
Reviewer notes verbatim (top 3): …
Replacement terms (if proposed): …
Sample traces: …
[y]es / [e]dit / [s]kip ?
```

Wait for explicit `y`, `e`, or `s` per ticket.

- `y` → create via Jira MCP. Capture returned key.
- `e` → ask what to change, redraft, ask again.
- `s` → record as skipped in the report.

## Step 7 — Write report

After all clusters handled, write `wiki/langsmith-feedback/YYYY-MM-DD-{N}d.md`:

```yaml
---
title: LangSmith Feedback Review — YYYY-MM-DD
type: telemetry
domain: ai
status: active
source: langsmith
run_date: YYYY-MM-DD
window_days: N
window_start: …
window_end: …
project: {langsmith_project}
total_runs_with_human_feedback: …
runs_with_notes: …
unsafe_label_count: …
unsafe_rate_pct: …
tickets_created: [KEY-…]
tickets_commented: [KEY-…]
tickets_blocked: […]
top_patterns: [...]
tags: [langsmith-feedback-review, langsmith]
last_updated: YYYY-MM-DD
---
```

Sections: Volumes, Top patterns, Dimensions hit, Intervention type split, Top finding (highest-N cluster), Critical cases, WoW delta vs prior report, Open questions, Artefacts.

Append a one-line entry to `wiki/log.md`:
```
## [YYYY-MM-DD] /langsmith-feedback-review {N}d · {runs} traces · {unsafe} unsafe · {tickets} tickets
```

## Hard rules

- **Never auto-create or auto-comment.** Every Jira write needs explicit `y` for that specific ticket.
- **Note is the unit of analysis.** Label-only traces (no note) deprioritised — surface count but don't cluster into tickets.
- **Reviewer-proposed replacement wording is gold.** Extract verbatim into ticket body — engineer doesn't have to interpret.
- **Don't invent new patterns.** Use the slugs from `framework.md` verbatim. If a note doesn't fit, leave `patterns: []` and capture the note in the verbatim field.
- **Critical/unsafe traces get individual tickets**, not clustering.
- **Default cadence: weekly 7d.** Larger windows for baselines / catch-up only.

$ARGUMENTS
