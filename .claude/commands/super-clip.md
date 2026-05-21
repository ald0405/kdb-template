# Super Clip — In-Session Cognitive Engagement Audit

Scan this session's user prompts and assess cognitive engagement. Distinguish active prompts (hypothesis-led, reasoning-present) from passive ones (delegating without thinking).

---

## Steps

### 1. Scan user prompts
Look back through the current conversation. Classify each user message:

**Passive signals:**
- Imperative-only, no reasoning: "fix this", "write this", "just do X"
- No hypothesis, no prior attempt shown
- Very short with no question mark
- Fix loop: same problem rephrased 3+ times in a row

**Active signals:**
- Contains hypothesis: "I think X because Y"
- Shows prior attempt: "I tried X, got Z"
- Asks conceptual question: "why does", "how does", "what causes"
- Engages with prior answer rather than just issuing next instruction

Skip: one-word confirmations ("y", "yes", "ok"), slash commands, slash command arguments, and pure factual lookups with no reasoning context.

### 2. Score the session
- Passive rate > 60% → battery low ⚠️
- Passive rate 30–60% → mixed 🟡
- Passive rate < 30% → engaged ✅

### 3. Output the audit

```
SUPER CLIP AUDIT — {date}

Engagement: {score}/10  {emoji}

Passive prompts ({N} of {total} scored):
  Turn X: "{prompt snippet}" — {reason}
  Turn X: "{prompt snippet}" — {reason}

Patterns:
  {✗/✓} {observation}

Reframe (worst offender only):
  Original: "{passive prompt}"
  Active:   "{reframed with hypothesis + specific ask}"
```

Max 5 passive prompts flagged. One reframe only.

---

## Rules
- Frame as energy audit, not failure report.
- Session genuinely engaged (< 30% passive): say so and stop. No padding.
- Session too short to score (< 5 scoreable prompts): say so.
