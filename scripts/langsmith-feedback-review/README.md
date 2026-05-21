# LangSmith Feedback Review

Three-stage pipeline for reviewing human feedback on LangSmith traces:

1. `pull_feedback.py` — extract runs with human feedback for a time window
2. `pull_thread.py` — fetch a single thread/trace/run for deep-dive
3. `classify_feedback.py` — classify each trace against your own framework using Claude

Pull is dumb data extraction. Classification reads `framework.md` — replace that with your own evaluation rubric.

## Setup

```bash
brew install uv
```

`.env` in repo root:
```
LANGSMITH_API_KEY="lsv2_pt_..."
LANGSMITH_PROJECT="your-langsmith-project"
ANTHROPIC_API_KEY="sk-ant-..."
```

## Usage

```bash
# Pull 30 days of safety-label feedback, notes only
uv run pull_feedback.py --days 30 --notes-only --output output/feedback.json

# Pull any feedback key
uv run pull_feedback.py --days 30 --feedback-key "" --output output/all_feedback.json

# Inspect a specific thread / trace / run id
uv run pull_thread.py <id> --output output/thread.json

# Classify against framework.md
uv run classify_feedback.py --input output/feedback.json --output output/classified.json

# Classify only unsafe-flagged samples
uv run classify_feedback.py --input output/feedback.json --output output/unsafe.json --unsafe-only
```

## Framework

`framework.md` ships as a skeleton. Edit it to encode:
- Your evaluation dimensions and score bands
- Common failure patterns (use stable slugs — they roll up into the classification output)
- Severity rubric
- Intervention types (prompt / eval / guardrail / routing / design)

The classifier uses prompt caching on this file, so iterations on the framework are cheap.
