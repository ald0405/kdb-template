#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "langsmith>=0.1.0",
#   "python-dotenv>=1.0.0",
# ]
# ///
"""Pull errored runs from LangSmith. Thin extraction layer — no reasoning.

Usage:
    python pull_errors.py --days 7
    python pull_errors.py --days 30 --project your-project
    python pull_errors.py --days 7 --output errors.json

Reads LANGSMITH_API_KEY from ../../.env (repo root) or the path passed via --env-file.

Output: JSON to stdout (or --output path). Groups runs by error class, keeps up to
N samples per class. Does NOT pre-filter any class — surfaces everything so
downstream reasoning is grounded in real data, not assumptions.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from langsmith import Client


DEFAULT_PROJECT = os.getenv("LANGSMITH_PROJECT", "your-langsmith-project")
DEFAULT_API_URL = os.getenv("LANGSMITH_API_URL", "https://eu.api.smith.langchain.com")
DEFAULT_SAMPLES_PER_CLASS = 5
DEFAULT_RUN_LIMIT = 5000


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--days", type=int, default=7, help="Lookback window in days (default 7).")
    p.add_argument("--project", default=DEFAULT_PROJECT, help=f"LangSmith project name (default {DEFAULT_PROJECT}).")
    p.add_argument("--api-url", default=DEFAULT_API_URL, help=f"LangSmith API URL (default {DEFAULT_API_URL}).")
    p.add_argument("--env-file", default=None, help="Path to .env (default: repo root .env).")
    p.add_argument("--samples", type=int, default=DEFAULT_SAMPLES_PER_CLASS, help=f"Samples per error class (default {DEFAULT_SAMPLES_PER_CLASS}).")
    p.add_argument("--max-runs", type=int, default=DEFAULT_RUN_LIMIT, help=f"Cap total runs collected from paginated iterator (default {DEFAULT_RUN_LIMIT}).")
    p.add_argument("--output", default=None, help="Write JSON to this path instead of stdout.")
    p.add_argument("--include-non-root", action="store_true", help="Include non-root runs (default: root only).")
    return p.parse_args()


def load_env(env_file: str | None) -> str:
    if env_file:
        load_dotenv(env_file)
    else:
        repo_root = Path(__file__).resolve().parent.parent.parent
        load_dotenv(repo_root / ".env")

    api_key = os.getenv("LANGSMITH_API_KEY")
    if not api_key:
        print("ERROR: LANGSMITH_API_KEY not set in .env", file=sys.stderr)
        sys.exit(1)
    return api_key


def classify_error(error_str: str) -> str:
    """Return a stable class key for an error string.

    Strategy: extract the exception class name + key distinguishing tokens.
    Conservative — when in doubt, give it its own bucket. Downstream
    categorisation can merge buckets after looking at samples.
    """
    if not error_str:
        return "Unknown"

    s = error_str.strip()

    # ChatGoogleGenerativeAIError + model name
    m = re.match(r"ChatGoogleGenerativeAIError\('Error calling model \\?'([^'\\]+)\\?''", s)
    if m:
        return f"ChatGoogleGenerativeAIError::{m.group(1)}"

    # HTTPException with status + detail keyword
    m = re.match(r"HTTPException\(status_code=(\d+),\s*detail=\"?([^\",]+)", s)
    if m:
        status, detail_head = m.group(1), m.group(2).strip()
        detail_key = re.split(r"[:,]", detail_head)[0].strip().lower().replace(" ", "_")
        return f"HTTPException_{status}::{detail_key}"

    # gRPC-style code error
    m = re.match(r"ClientError\(\"(\d+)\s+([A-Z_]+)", s)
    if m:
        return f"ClientError_{m.group(1)}_{m.group(2)}"

    # NotFoundError with code
    m = re.match(r"NotFoundError\('Error code: (\d+)'\)", s)
    if m:
        return f"NotFoundError_{m.group(1)}"

    # Fallback: first exception class name
    m = re.match(r"([A-Z][A-Za-z]+(?:Error|Exception))", s)
    if m:
        return m.group(1)

    return "Unclassified"


def safe_str(v) -> str:
    if v is None:
        return ""
    if isinstance(v, str):
        return v
    try:
        return json.dumps(v, default=str)[:2000]
    except Exception:
        return str(v)[:2000]


def truncate(s: str, n: int = 300) -> str:
    if s is None:
        return ""
    s = str(s)
    return s if len(s) <= n else s[: n - 1] + "…"


def run_to_sample(run) -> dict:
    inputs = getattr(run, "inputs", {}) or {}
    human_input = ""
    if isinstance(inputs, dict):
        for k in ("messages", "input", "question", "query"):
            if k in inputs:
                human_input = truncate(safe_str(inputs[k]))
                break
        if not human_input:
            human_input = truncate(safe_str(inputs))

    return {
        "run_id": str(getattr(run, "id", "")),
        "name": getattr(run, "name", None),
        "start_time": getattr(run, "start_time", None).isoformat() if getattr(run, "start_time", None) else None,
        "end_time": getattr(run, "end_time", None).isoformat() if getattr(run, "end_time", None) else None,
        "input_preview": human_input,
        "error": truncate(safe_str(getattr(run, "error", "")), 500),
        "trace_url": f"https://eu.smith.langchain.com/o/?runId={getattr(run, 'id', '')}",
    }


def main() -> int:
    args = parse_args()
    api_key = load_env(args.env_file)

    end_ts = datetime.now(timezone.utc)
    start_ts = end_ts - timedelta(days=args.days)

    client = Client(api_url=args.api_url, api_key=api_key)

    print(
        f"[INFO] Fetching errored runs · project={args.project} · "
        f"window={start_ts.isoformat()} → {end_ts.isoformat()} · max_runs={args.max_runs}",
        file=sys.stderr,
    )

    runs_iter = client.list_runs(
        project_name=args.project,
        error=True,
        start_time=start_ts,
        end_time=end_ts,
        is_root=(not args.include_non_root),
    )

    runs = []
    for r in runs_iter:
        runs.append(r)
        if len(runs) >= args.max_runs:
            print(f"[WARN] Hit max-runs cap of {args.max_runs}; results truncated", file=sys.stderr)
            break
    print(f"[INFO] Fetched {len(runs)} errored runs", file=sys.stderr)

    by_class: dict[str, list] = defaultdict(list)
    for r in runs:
        err = safe_str(getattr(r, "error", ""))
        cls = classify_error(err)
        by_class[cls].append(r)

    categories = []
    for cls, group in sorted(by_class.items(), key=lambda kv: -len(kv[1])):
        group_sorted = sorted(
            group,
            key=lambda r: getattr(r, "start_time", datetime.min.replace(tzinfo=timezone.utc)),
        )
        first = group_sorted[0]
        last = group_sorted[-1]
        samples = [run_to_sample(r) for r in group_sorted[-args.samples:]]
        categories.append({
            "class": cls,
            "count": len(group),
            "first_seen": getattr(first, "start_time", None).isoformat() if getattr(first, "start_time", None) else None,
            "last_seen": getattr(last, "start_time", None).isoformat() if getattr(last, "start_time", None) else None,
            "samples": samples,
        })

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "project": args.project,
        "window": {
            "start": start_ts.isoformat(),
            "end": end_ts.isoformat(),
            "days": args.days,
        },
        "total_errors": len(runs),
        "category_count": len(categories),
        "categories": categories,
    }

    out_str = json.dumps(payload, indent=2, default=str)
    if args.output:
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        Path(args.output).write_text(out_str)
        print(f"[INFO] Wrote {args.output}", file=sys.stderr)
    else:
        print(out_str)

    return 0


if __name__ == "__main__":
    sys.exit(main())
