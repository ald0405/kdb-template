# Error Triage

Thin LangSmith → JSON extraction layer. Reasoning, categorisation, and ticket creation happen in the session via the `/error-triage` slash command — this script is just data pull.

## Setup

No venv needed. Dependencies declared inline (PEP 723) — `uv` resolves on each run.

Install uv once if not present:
```bash
brew install uv
```

Set `LANGSMITH_API_KEY` in the repo root `.env`:
```
LANGSMITH_API_KEY="lsv2_pt_..."
LANGSMITH_PROJECT="your-langsmith-project"   # optional, overrides default
```

## Usage

```bash
# Default: 7-day window, root runs only
uv run pull_errors.py

# 30-day baseline
uv run pull_errors.py --days 30 --output output/baseline.json

# Different project name
uv run pull_errors.py --project your-project

# Include non-root runs (deeper diagnosis)
uv run pull_errors.py --include-non-root
```

Output: JSON to stdout or `--output` path. 5 samples per error class with input preview, error string, and trace URL.

## Design notes

- **No pre-filtering of error classes.** All errors surface in their own buckets. `ClientError 499 CANCELLED` in particular needs sample-trace inspection before classifying as noise (gRPC `CANCELLED` can mean user-drop OR upstream timeout OR internal asyncio cancellation).
- **Classification key** combines exception class + distinguishing token (status code, model name) — stable for dedup against open tickets.
- **Truncation** on input previews (300 chars) and error strings (500 chars) — keeps JSON small for the assistant context window.
- **Inline deps via PEP 723** — `uv` reads the `# /// script` block at top of `pull_errors.py`, creates an ephemeral env, runs. No `requirements.txt` needed (kept for legacy `pip install -r` users).
