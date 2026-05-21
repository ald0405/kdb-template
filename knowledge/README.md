# knowledge/ — what KDB loads about your world

This directory is the **static** half of KDB's context. `wiki/` is the **dynamic** half (synthesis that compounds). `knowledge/` is the stuff that doesn't change every week: who's on the team, what the OKRs are, what the glossary terms mean.

Claude loads these files on demand — not all at once. Each slash command reads only what it needs.

## Load order

| When | File | Why |
|------|------|-----|
| Every session, implicitly via `CLAUDE.md` | `team.md`, `people/*.md` | Match names correctly in any output |
| `/data`, `/wiki-brief` | `dashboard-index.md`, `okrs-and-sprint-goals.md` | Knows which dashboards back which initiatives |
| `/product`, `/decision`, `/wiki-ingest` | `prd-template.md`, `product-glossary.md` | Uses your PRD shape and your domain language |
| `/comms` | `slack-channels.md` | Picks the right channel without guessing |
| `/stakeholder-scan`, `/prep` | `people/*.md` | Loads the per-person profile and operating rules |

## Refresh cadence

- **`team.md`, `people/*.md`** — update when someone joins, leaves, or changes role
- **`okrs-and-sprint-goals.md`** — top of each quarter, plus mid-cycle if priorities shift
- **`dashboard-index.md`, `slack-channels.md`** — as you add new sources
- **`prd-template.md`, `product-glossary.md`** — when the team agrees on a change, not before

## What does NOT belong here

- Weekly metrics, briefs, decisions — those live in `wiki/`
- Stakeholder activity diffs week-over-week — `wiki/briefs/`
- Personal patterns, narrative reps — `wiki/craft/`
- Anything secret — `.env` and `.mcp.json`, both gitignored

Keep this directory boring. Boring is the point — it's the reference layer that lets the synthesis layer compound.
