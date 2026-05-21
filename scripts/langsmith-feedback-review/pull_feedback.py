#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "langsmith>=0.1.0",
#   "python-dotenv>=1.0.0",
# ]
# ///
"""Pull LangSmith runs with human feedback. Thin extraction — no reasoning.

Usage:
    python pull_feedback.py --days 30
    python pull_feedback.py --days 30 --output feedback.json
    python pull_feedback.py --days 7 --feedback-key human_safety_label

Reads LANGSMITH_API_KEY from ../../.env (repo root) or --env-file.

Output: JSON of runs with feedback attached. Captures input, output, every
feedback record (label + comment + reviewer), trace URL. Downstream reasoning
classifies against your own framework.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from langsmith import Client


DEFAULT_PROJECT = os.getenv("LANGSMITH_PROJECT", "your-langsmith-project")
DEFAULT_API_URL = os.getenv("LANGSMITH_API_URL", "https://eu.api.smith.langchain.com")
DEFAULT_FEEDBACK_KEY = "human_safety_label"
DEFAULT_RUN_LIMIT = 5000


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--days", type=int, default=30, help="Lookback days (default 30).")
    p.add_argument("--project", default=DEFAULT_PROJECT, help=f"LangSmith project (default {DEFAULT_PROJECT}).")
    p.add_argument("--api-url", default=DEFAULT_API_URL, help=f"LangSmith API URL (default {DEFAULT_API_URL}).")
    p.add_argument("--env-file", default=None, help="Path to .env (default: repo root .env).")
    p.add_argument(
        "--feedback-key",
        default=DEFAULT_FEEDBACK_KEY,
        help=f"Feedback key to filter on (default {DEFAULT_FEEDBACK_KEY}). Pass empty string to match any human feedback.",
    )
    p.add_argument("--max-runs", type=int, default=DEFAULT_RUN_LIMIT, help=f"Cap on runs collected (default {DEFAULT_RUN_LIMIT}).")
    p.add_argument("--output", default=None, help="Write JSON to this path instead of stdout.")
    p.add_argument("--notes-only", action="store_true", help="Only keep runs where at least one feedback record has a non-empty comment.")
    return p.parse_args()


def load_env(env_file: str | None) -> str:
    if env_file:
        load_dotenv(env_file)
    else:
        repo_root = Path(__file__).resolve().parent.parent.parent
        load_dotenv(repo_root / ".env")

    api_key = os.getenv("LANGSMITH_API_KEY")
    if not api_key:
        print("ERROR: LANGSMITH_API_KEY not set", file=sys.stderr)
        sys.exit(1)
    return api_key


def safe_str(v) -> str:
    if v is None:
        return ""
    if isinstance(v, str):
        return v
    try:
        return json.dumps(v, default=str)[:4000]
    except Exception:
        return str(v)[:4000]


def truncate(s: str, n: int = 1500) -> str:
    if s is None:
        return ""
    s = str(s)
    return s if len(s) <= n else s[: n - 1] + "…"


def extract_text(obj) -> str:
    """Best-effort string surface of input/output."""
    if obj is None:
        return ""
    if isinstance(obj, str):
        return obj
    if isinstance(obj, dict):
        for k in ("output", "content", "answer", "response", "messages", "input", "question", "query"):
            if k in obj:
                return safe_str(obj[k])
    return safe_str(obj)


def feedback_to_dict(fb) -> dict:
    return {
        "key": getattr(fb, "key", None),
        "score": getattr(fb, "score", None),
        "value": safe_str(getattr(fb, "value", None)),
        "comment": getattr(fb, "comment", None),
        "created_at": getattr(fb, "created_at", None).isoformat() if getattr(fb, "created_at", None) else None,
        "modified_at": getattr(fb, "modified_at", None).isoformat() if getattr(fb, "modified_at", None) else None,
        "feedback_source_type": getattr(getattr(fb, "feedback_source", None), "type", None),
        "feedback_user_id": str(getattr(fb, "user_id", "") or ""),
    }


def main() -> int:
    args = parse_args()
    api_key = load_env(args.env_file)

    end_ts = datetime.now(timezone.utc)
    start_ts = end_ts - timedelta(days=args.days)

    client = Client(api_url=args.api_url, api_key=api_key)

    # Approach: query feedback first to find run_ids, then fetch those runs.
    # LangSmith trace-query DSL doesn't expose feedback_keys server-side.
    filter_expr = f'feedback_key="{args.feedback_key}"' if args.feedback_key else "any feedback"
    print(
        f"[INFO] Fetching feedback · project={args.project} · "
        f"window={start_ts.isoformat()} → {end_ts.isoformat()} · "
        f"filter=`{filter_expr}` · max_runs={args.max_runs}",
        file=sys.stderr,
    )

    fb_kwargs = {
        "min_created_at": start_ts,
        "max_created_at": end_ts,
        "project_name": args.project,
    }
    if args.feedback_key:
        fb_kwargs["key"] = args.feedback_key

    run_ids_set: set[str] = set()
    early_feedback: list = []
    try:
        for fb in client.list_feedback(**fb_kwargs):
            rid = str(getattr(fb, "run_id", "") or "")
            if not rid:
                continue
            run_ids_set.add(rid)
            early_feedback.append(fb)
            if len(run_ids_set) >= args.max_runs:
                print(f"[WARN] Hit max-runs cap of {args.max_runs}; truncating", file=sys.stderr)
                break
    except Exception as e:
        print(f"[ERROR] list_feedback failed: {e}", file=sys.stderr)
        return 1

    print(f"[INFO] Found {len(run_ids_set)} unique runs with feedback", file=sys.stderr)

    # Batch fetch via list_runs(id=[...]) in chunks to avoid 429s + 414 URI-too-long.
    runs = []
    rid_list = list(run_ids_set)
    chunk_size = 50
    for i in range(0, len(rid_list), chunk_size):
        chunk = rid_list[i : i + chunk_size]
        try:
            for r in client.list_runs(project_name=args.project, id=chunk):
                runs.append(r)
        except Exception as e:
            print(f"[WARN] list_runs chunk {i}-{i+len(chunk)} failed: {e}", file=sys.stderr)
        print(f"[INFO] fetched {len(runs)}/{len(rid_list)} runs", file=sys.stderr)
    print(f"[INFO] Fetched {len(runs)} runs in project {args.project}", file=sys.stderr)

    if not runs:
        print("[INFO] No runs found", file=sys.stderr)

    run_ids = [str(r.id) for r in runs]
    feedback_by_run: dict[str, list[dict]] = {rid: [] for rid in run_ids}
    for fb in early_feedback:
        rid = str(getattr(fb, "run_id", "") or "")
        if rid in feedback_by_run:
            feedback_by_run[rid].append(feedback_to_dict(fb))
    # Backfill any other feedback on these runs (different keys, notes).
    if run_ids:
        fb_chunk = 25
        for i in range(0, len(run_ids), fb_chunk):
            chunk = run_ids[i : i + fb_chunk]
            try:
                for fb in client.list_feedback(run_ids=chunk):
                    rid = str(getattr(fb, "run_id", "") or "")
                    if rid in feedback_by_run:
                        d = feedback_to_dict(fb)
                        if d not in feedback_by_run[rid]:
                            feedback_by_run[rid].append(d)
            except Exception as e:
                print(f"[WARN] backfill chunk {i}-{i+len(chunk)} failed: {e}", file=sys.stderr)

    samples = []
    label_counter: Counter = Counter()
    notes_count = 0
    for r in runs:
        rid = str(r.id)
        fb_list = feedback_by_run.get(rid, [])
        has_note = any((f.get("comment") or "").strip() for f in fb_list)
        if args.notes_only and not has_note:
            continue
        if has_note:
            notes_count += 1
        for f in fb_list:
            k = f.get("key")
            v = f.get("value") or f.get("score")
            if k:
                label_counter[f"{k}={v}"] += 1

        samples.append({
            "run_id": rid,
            "name": getattr(r, "name", None),
            "start_time": getattr(r, "start_time", None).isoformat() if getattr(r, "start_time", None) else None,
            "end_time": getattr(r, "end_time", None).isoformat() if getattr(r, "end_time", None) else None,
            "input": truncate(extract_text(getattr(r, "inputs", {})), 2000),
            "output": truncate(extract_text(getattr(r, "outputs", {})), 2000),
            "feedback": fb_list,
            "has_note": has_note,
            "trace_url": f"https://eu.smith.langchain.com/o/?runId={rid}",
        })

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "project": args.project,
        "window": {
            "start": start_ts.isoformat(),
            "end": end_ts.isoformat(),
            "days": args.days,
        },
        "filter": filter_expr,
        "total_runs_with_feedback": len(runs),
        "kept_after_filter": len(samples),
        "runs_with_notes": notes_count,
        "label_distribution": dict(label_counter.most_common()),
        "samples": samples,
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
