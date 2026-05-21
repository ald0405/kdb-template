---
title: Solution before problem
slug: solution-before-problem
type: pattern
status: starter
fires: 0
audience: pm
tags: [discovery, problem-framing, jtbd]
last_updated: 2026-05-01
---

# Solution before problem

## Pattern
The team starts naming features, screens, or model architectures before the problem is named in the patient's or user's words. PRD opens with "we will build X". Discovery work, if any, was used to validate a pre-formed shape rather than to discover the shape. The feature ships and either solves a problem nobody had, or solves the right problem in the wrong shape.

This pattern is especially common in AI-product work — the model capability is exciting, the use case follows.

## How to spot
- Kickoff doc opens with implementation language ("we'll use a multi-agent...")
- Problem statement is a paraphrase of the proposed solution
- "Users want X" with no quote, transcript, or trace cited as evidence
- Discovery was a single round of interviews after the build started
- Team can describe the feature in detail but struggles to state the user's job in one sentence

## Counter-move
Force the problem to be expressed in three independent forms before scope locks:

- **One-sentence job** — what does the user hire this for? Use JTBD phrasing.
- **Verbatim** — at least one direct quote, transcript line, or support ticket showing the unmet need.
- **Counterfactual** — describe what the user does today without the product. If "nothing" or "they don't", problem is unproven.

If any of the three is missing, problem isn't ready. Push back on shape conversations until it is. This is unpopular early and load-bearing later.

## Reps
- (none yet — this is a starter pattern)
