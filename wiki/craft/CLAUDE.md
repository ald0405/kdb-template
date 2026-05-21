# Craft layer conventions

The `wiki/craft/` layer is the PM's compounding personal practice. Distinct from `wiki/decisions/` (what was decided) and `wiki/reflections/` (what was learned this week). Craft is the **persistent toolkit**: checklist before shipping, patterns observed across cycles, narrative reps, portfolio of work.

Generic. Designed for any product manager. Personal content lives in gitignored files; this directory ships starters + templates.

## Layout

```
wiki/craft/
├── CLAUDE.md                     # this file
├── checklist.md                  # canonical pre-ship checklist
├── operating-rules.md            # meta-doc: how to derive per-stakeholder rules
├── patterns/
│   ├── _template.md              # blank pattern scaffold
│   ├── _starter/                 # tracked seed patterns — adopt or delete
│   └── *.md                      # personal patterns (gitignored)
├── narrative-log.md              # weekly leader-voice reps log (gitignored)
└── shipped.md                    # portfolio for perf cycle (gitignored)
```

## Patterns — what counts

A **pattern** is a repeatable failure or success mode. Two-strike rule:

- **Note** = observed once. File at `wiki/craft/patterns/{slug}.md` with `fires: 1`, `status: note`.
- **Pattern** = observed twice or more. Bump `fires`, set `status: pattern`. Add a "How to spot" section so future-you can flag mid-task, not in retrospect.
- **Starter** = generic seed shipped with template. `status: starter`. Adopt by editing or delete.

The discipline is **promotion, not collection**. A note that never fires twice gets archived (move to `_archive/` or delete). A pattern that fires four times gets a "Reps" section listing each firing with date + context.

## Pattern frontmatter

```yaml
---
title: Scope creep mid-sprint
slug: scope-creep
type: pattern
status: pattern              # note | pattern | starter | archived
fires: 3                     # increment on each firing
first_seen: 2026-04-12
last_seen: 2026-04-30
audience: pm                 # pm | leader | ic — who benefits
tags: [scope, discovery]
last_updated: 2026-04-30
---
```

## Page structure

1. Frontmatter
2. **Pattern** — one paragraph: the failure/success mode in plain words
3. **How to spot** — early signals before it bites
4. **Counter-move** — the action that breaks the pattern
5. **Reps** — dated list, one line each: where it fired, what context, what you did

Reps section is the compounding asset. Re-reading reps before a high-stakes decision is the entire point of the layer.

## Commands

- `/pattern note "{theme}"` — file a new note (fires=1)
- `/pattern fire {slug}` — increment counter, append a rep line
- `/pattern promote {slug}` — note → pattern (requires fires ≥ 2)
- `/pattern list` — show all patterns sorted by fires desc
- `/pattern archive {slug}` — move stale note to `_archive/`

## Skill: pattern-detector

Runs passively during `/reflect`, `/decision`, and `/wiki-brief`. Scans content for repeat themes against existing patterns. When a theme matches an existing pattern, suggests `/pattern fire {slug}`. When a theme is new but could become a pattern, suggests `/pattern note`.

Detector never files automatically — it surfaces. PM decides.

## What does NOT belong here

- Specific stakeholder rules (live in `knowledge/people/{slug}.md` under `## Operating rules`)
- One-off learnings from a single project (live in `wiki/reflections/`)
- Decisions (live in `wiki/decisions/`)
- Personal voice coaching from Claude memory (stays in memory layer)

## Update discipline

- Bump `fires` and `last_seen` on every firing. Don't lose the count.
- Append to Reps, never overwrite.
- If a pattern stops firing for 6 months, mark `status: archived` and move to `_archive/`. Don't delete — old patterns sometimes resurface.

## Index

`wiki/index.md` lists craft pages under `## Craft`. New patterns add a one-line index entry on first promotion (note → pattern).
