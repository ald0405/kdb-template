Query the wiki. Answer a question from accumulated synthesis — decisions, metrics, initiatives, briefs — with citations. Read-only.

This is the read side of the compounding loop. Other commands write to the wiki; `/recall` reads it back so the context you've built actually gets used.

## Usage

`/recall {topic or question}` — e.g. `/recall why did we drop the email gate?` or `/recall activation rate trend`
`/recall {topic} --deep` — also pull the linked Notion source(s) for living detail, not just the wiki synthesis.

If no argument: ask what to look up.

## Steps

### Step 1 — Start from the index

Read `wiki/index.md` first — always. It's the catalogue. Identify candidate pages by matching the topic against entries under Metrics, Initiatives, Decisions, Competitors, Weekly Briefs, Reflections.

Never bulk-load the wiki. Pick the 2-5 most relevant pages from the index, then drill in.

### Step 2 — Drill into the relevant pages

Read the candidate pages. Follow `[[wikilinks]]` one hop when a linked page is clearly part of the answer (e.g. a decision links the initiative it served). Don't crawl the whole graph.

### Step 3 — Synthesise the answer

```
*RECALL — {the question}*

*ANSWER*
{2-5 sentences. Direct. Lead with the answer.}

*BASIS*
- {claim} — [[page-slug]] ({last_updated})
- {claim} — [[page-slug]] ({last_updated})

*FRESHNESS*
{Flag any cited page with status: active and last_updated > 60 days as possibly stale. Flag any contradiction between cited pages. If all fresh, say "current".}

*GO DEEPER*
{Notion source link(s) from the cited pages' frontmatter, if the user wants the living document.}
```

### Step 4 — Handle gaps honestly

- **Nothing in the index matches** → say so. Don't invent. Offer: "Not in the wiki yet. Want me to `/wiki-ingest` a source, or pull it live with `/data`?"
- **Thin coverage** (one weak page) → answer from it but flag the thinness.
- **`--deep`** → after the wiki synthesis, fetch the linked Notion page(s) and add a "From the source" block. Wiki owns synthesis; Notion owns the living doc.

## Rules

- Read `wiki/index.md` first — always. Then `wiki/CLAUDE.md` if you need the conventions.
- Read-only. `/recall` never writes to the wiki, Notion, Slack, or Jira.
- Cite every claim to a page. No citation, no claim.
- Never invent a fact to fill a gap. Absence is a valid answer — surface it and offer the ingest path.
- Respect the Notion boundary: the wiki holds synthesis and rationale; defer to the linked Notion source for current document detail.
