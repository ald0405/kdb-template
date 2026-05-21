#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["langsmith>=0.1.0", "python-dotenv>=1.0.0"]
# ///
"""Pull a single thread/trace/run from LangSmith for investigation.

Usage: python pull_thread.py <id> [--project your-project]

Tries id as: thread_id (session_id metadata), trace_id, run_id. Outputs all
matching runs in chronological order with inputs/outputs/feedback.
"""
from __future__ import annotations
import argparse, json, os, sys
from pathlib import Path
from datetime import datetime, timezone
from dotenv import load_dotenv
from langsmith import Client

DEFAULT_PROJECT = os.getenv("LANGSMITH_PROJECT", "your-langsmith-project")
DEFAULT_API_URL = os.getenv("LANGSMITH_API_URL", "https://eu.api.smith.langchain.com")


def safe(v):
    if v is None: return ""
    if isinstance(v, str): return v
    try: return json.dumps(v, default=str)
    except Exception: return str(v)


def run_to_dict(r, feedback_list):
    return {
        "run_id": str(r.id),
        "name": getattr(r, "name", None),
        "run_type": getattr(r, "run_type", None),
        "start_time": getattr(r, "start_time", None).isoformat() if getattr(r, "start_time", None) else None,
        "end_time": getattr(r, "end_time", None).isoformat() if getattr(r, "end_time", None) else None,
        "trace_id": str(getattr(r, "trace_id", "")),
        "parent_run_id": str(getattr(r, "parent_run_id", "") or ""),
        "is_root": (str(getattr(r, "parent_run_id", "") or "") == ""),
        "session_id": str(getattr(r, "session_id", "") or ""),
        "thread_id": (getattr(r, "extra", {}) or {}).get("metadata", {}).get("thread_id") if isinstance(getattr(r, "extra", None), dict) else None,
        "inputs": getattr(r, "inputs", None),
        "outputs": getattr(r, "outputs", None),
        "error": getattr(r, "error", None),
        "feedback": feedback_list,
        "trace_url": f"https://eu.smith.langchain.com/o/?runId={r.id}",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("id")
    ap.add_argument("--project", default=DEFAULT_PROJECT)
    ap.add_argument("--api-url", default=DEFAULT_API_URL)
    ap.add_argument("--output", default=None)
    args = ap.parse_args()

    load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")
    key = os.getenv("LANGSMITH_API_KEY")
    if not key:
        print("ERROR: LANGSMITH_API_KEY not set", file=sys.stderr); sys.exit(1)
    client = Client(api_url=args.api_url, api_key=key)

    target = args.id
    runs = []

    # 1) Try as thread_id via metadata filter
    print(f"[INFO] trying thread_id metadata filter for {target}", file=sys.stderr)
    try:
        for r in client.list_runs(
            project_name=args.project,
            filter=f'and(eq(metadata_key, "thread_id"), eq(metadata_value, "{target}"))',
        ):
            runs.append(r)
        print(f"[INFO]   thread_id match: {len(runs)} runs", file=sys.stderr)
    except Exception as e:
        print(f"[WARN] thread_id filter failed: {e}", file=sys.stderr)

    # 2) Try as session_id
    if not runs:
        print(f"[INFO] trying session_id filter", file=sys.stderr)
        try:
            for r in client.list_runs(
                project_name=args.project,
                filter=f'eq(session_id, "{target}")',
            ):
                runs.append(r)
            print(f"[INFO]   session_id match: {len(runs)} runs", file=sys.stderr)
        except Exception as e:
            print(f"[WARN] session_id filter failed: {e}", file=sys.stderr)

    # 3) Try as trace_id
    if not runs:
        print(f"[INFO] trying trace_id={target}", file=sys.stderr)
        try:
            for r in client.list_runs(project_name=args.project, trace_id=target):
                runs.append(r)
            print(f"[INFO]   trace_id match: {len(runs)} runs", file=sys.stderr)
        except Exception as e:
            print(f"[WARN] trace_id filter failed: {e}", file=sys.stderr)

    # 4) Try as run_id directly
    if not runs:
        print(f"[INFO] trying run_id={target}", file=sys.stderr)
        try:
            r = client.read_run(target)
            runs.append(r)
            tid = str(getattr(r, "trace_id", ""))
            if tid:
                for sib in client.list_runs(project_name=args.project, trace_id=tid):
                    if str(sib.id) != target:
                        runs.append(sib)
            print(f"[INFO]   run+siblings: {len(runs)} runs", file=sys.stderr)
        except Exception as e:
            print(f"[WARN] read_run failed: {e}", file=sys.stderr)

    if not runs:
        print(f"[ERROR] no runs found for {target}", file=sys.stderr); sys.exit(2)

    run_ids = [str(r.id) for r in runs]
    fb_by_run = {rid: [] for rid in run_ids}
    chunk = 25
    for i in range(0, len(run_ids), chunk):
        try:
            for fb in client.list_feedback(run_ids=run_ids[i:i+chunk]):
                rid = str(fb.run_id)
                if rid in fb_by_run:
                    fb_by_run[rid].append({
                        "key": getattr(fb, "key", None),
                        "score": getattr(fb, "score", None),
                        "value": safe(getattr(fb, "value", None)),
                        "comment": getattr(fb, "comment", None),
                        "created_at": getattr(fb, "created_at", None).isoformat() if getattr(fb, "created_at", None) else None,
                        "user_id": str(getattr(fb, "user_id", "") or ""),
                    })
        except Exception as e:
            print(f"[WARN] feedback chunk {i} failed: {e}", file=sys.stderr)

    out_runs = sorted(
        [run_to_dict(r, fb_by_run.get(str(r.id), [])) for r in runs],
        key=lambda d: d.get("start_time") or "",
    )

    payload = {
        "query_id": target,
        "project": args.project,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "run_count": len(out_runs),
        "runs": out_runs,
    }
    out = json.dumps(payload, indent=2, default=str)
    if args.output:
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        Path(args.output).write_text(out)
        print(f"[INFO] wrote {args.output}", file=sys.stderr)
    else:
        print(out)


if __name__ == "__main__":
    main()
