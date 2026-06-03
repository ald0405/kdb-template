---
title: Collapse signup to a single screen
type: decision
domain: onboarding
status: decided
source: notion
tags: [type/decision, domain/onboarding, status/decided, source/notion]
last_updated: 2026-05-12
---

> **Worked example.** Fictional decision. Shows what `/decision` files: the choice, the why, who was in the room, and what it implies. Delete all `_example-*` pages once your real wiki has content.

# Collapse signup to a single screen

## Decision
Replace the 4-step signup wizard with a single screen: email + password, everything else deferred to post-activation. Shipped 2026-05-12 under the [[_example-onboarding-revamp]] initiative.

## Why
- Discovery funnel analysis: ~60% of mobile-web drop-off happened inside the wizard, before the first activity.
- 8 user interviews: new users wanted to "just try it" — profile setup felt like a tax before any value.
- Cheapest test of the riskiest assumption (that step-count, not interest, drove the drop).

## Who
- Decided by: PM + Design lead + Eng lead.
- Informed: Growth, Support.
- No leadership sign-off needed — reversible, behind a flag.

## Implications
- Profile fields (goal, experience level) now collected after first activity, not before. Personalisation that depended on them is deferred one session.
- If activation lifts but W4 retention doesn't, the deferred fields may be doing real work — revisit before removing them permanently.
- Reversible: old wizard kept behind a flag for 30 days.

## Related
- [[_example-onboarding-revamp]] — the initiative this served
- [[_example-activation-rate]] — the metric it moved
- [[_example-2026-W20]] — brief confirming the lift

## Context log
- [2026-05-12] Decided and shipped behind a flag. 50/50 rollout for week 1, full rollout 2026-05-19 after the +3.1pt activation read.
