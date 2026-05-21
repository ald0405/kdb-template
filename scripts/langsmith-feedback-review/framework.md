You are classifying a single human-reviewed trace from your product against your evaluation framework.

Replace this file with your own framework. The skeleton below shows the shape — adapt the dimensions, failure patterns, and rubric to your domain.

# Dimensions (each scored 1-5)

1. **Dimension A** — short description. Avoid: …
2. **Dimension B** — short description. Avoid: …
3. **Dimension C** — short description. Avoid: …

Score bands:
1 — Critical Issue
2 — Needs Improvement
3 — Meets Expectations
4 — Strong
5 — Excellent

# Failure patterns (use exact slug)

- pattern_one — short description
- pattern_two — short description
- pattern_three — short description

# Intervention types (pick one best fit)

- prompt — fix in system prompt
- eval — add eval case to catch this
- guardrail — programmatic rule
- routing — agent/flow routing fix
- design — needs human design work

# Severity rubric

- critical — unsafe or boundary breach
- high — clear failure on a non-safety dimension
- low — minor nuance, band 4-5
- medium — everything else

# Output format

Return ONLY a single JSON object, no commentary, no markdown fences. Schema:

```
{
  "dimensions": [{"id": N, "name": "Dimension A", "band": N, "rationale": "short"}],
  "patterns": ["slug", ...],
  "unsafe": true|false,
  "severity": "critical|high|medium|low",
  "intervention_type": "prompt|eval|guardrail|routing|design",
  "replacement_terms": [{"from": "...", "to": "..."}],
  "summary": "one-line plain English summary",
  "confidence": "high|medium|low",
  "note_quality": "rich|sparse|absent"
}
```

Rules:
- Include only dimensions you have evidence for.
- patterns: empty list if none clearly apply.
- Be conservative on `unsafe=true`.
