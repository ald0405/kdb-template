---
title: Activation Rate
type: metric
domain: cross-cutting
status: active
source: amplitude-EXAMPLE
tags: [type/metric, domain/onboarding, status/active, source/amplitude]
last_updated: 2026-05-18
---

> **Worked example.** Fictional product, fictional numbers. Shows what a metric page looks like once `/wiki-brief` has annotated it a few times. Delete all `_example-*` pages once your real wiki has content: `rm wiki/*/_example-*`.

# Activation Rate

## Summary
Share of new signups who complete their first key action (logging an activity) within 7 days of signing up. The leading indicator for retention — activated users retain at ~3x the rate of non-activated. Owned by the onboarding workstream; the metric the [[_example-onboarding-revamp]] initiative is trying to move.

## Definition
- **Numerator:** signups who log ≥1 activity within 7 days of account creation.
- **Denominator:** all signups in the cohort week.
- **Source:** Amplitude funnel `EXAMPLE` — `Sign Up` → `First Activity Logged`, 7-day window.
- **Caveat:** counts the action, not the habit. A user can activate and still churn. Pair with W4 retention.

## Related
- [[_example-onboarding-revamp]] — the initiative driving this metric
- [[_example-2026-05-12-shorten-signup]] — decision that moved it
- [[_example-2026-W20]] — brief where the lift first showed

## Context log
- [2026-05-18] 41.2% (+3.1pts WoW). First full week after the single-screen signup shipped 2026-05-12. Lift concentrated in mobile web, where the old multi-step wizard dropped hardest. See [[_example-2026-W20]].
- [2026-05-11] 38.1% (+0.4pts WoW). Flat. Pre-change baseline. Wizard still live.
- [2026-05-04] 37.7%. Baseline established for the [[_example-onboarding-revamp]] discovery phase.
