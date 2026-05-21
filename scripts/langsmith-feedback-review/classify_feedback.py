#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "anthropic>=0.40.0",
#   "python-dotenv>=1.0.0",
# ]
# ///
"""Classify human-reviewed LangSmith traces against your own evaluation framework.

Reads: feedback JSON from pull_feedback.py
Writes: classified JSON

Loads the framework system prompt from ./framework.md (in this directory) — edit
that file to define your own dimensions, failure patterns, severity rubric, and
output schema. The default framework.md is a generic skeleton.

Uses prompt caching on the framework system prompt.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

from dotenv import load_dotenv
import anthropic


MODEL = os.getenv("CLASSIFY_MODEL", "claude-sonnet-4-6")
REPO_ROOT = Path(__file__).resolve().parent.parent.parent
FRAMEWORK_PATH = Path(__file__).resolve().parent / "framework.md"


def load_framework() -> str:
    if not FRAMEWORK_PATH.exists():
        print(f"ERROR: framework prompt not found at {FRAMEWORK_PATH}", file=sys.stderr)
        sys.exit(1)
    return FRAMEWORK_PATH.read_text()


def load_anthropic_key() -> str:
    load_dotenv(REPO_ROOT / ".env")
    k = os.getenv("ANTHROPIC_API_KEY")
    if not k:
        print("ERROR: ANTHROPIC_API_KEY not set", file=sys.stderr)
        sys.exit(1)
    return k


def build_user_block(sample: dict) -> str:
    fb_lines = []
    for f in sample.get("feedback", []):
        key = f.get("key")
        val = f.get("value") or f.get("score")
        comment = (f.get("comment") or "").strip()
        line = f"- key={key} value={val}"
        if comment:
            line += f" | note: {comment}"
        fb_lines.append(line)
    feedback_block = "\n".join(fb_lines) if fb_lines else "(none)"

    inp = (sample.get("input") or "")[:1500]
    out = (sample.get("output") or "")[:1500]

    return f"""# Trace

run_id: {sample.get('run_id')}
trace_url: {sample.get('trace_url')}

## Input (truncated)
{inp}

## Output (truncated)
{out}

## Feedback records
{feedback_block}

Classify this trace per the schema."""


def classify_one(client: anthropic.Anthropic, system_prompt: str, sample: dict, max_retries: int = 3) -> dict:
    user_msg = build_user_block(sample)
    for attempt in range(max_retries):
        try:
            resp = client.messages.create(
                model=MODEL,
                max_tokens=1200,
                system=[
                    {
                        "type": "text",
                        "text": system_prompt,
                        "cache_control": {"type": "ephemeral"},
                    }
                ],
                messages=[{"role": "user", "content": user_msg}],
            )
            txt = resp.content[0].text.strip()
            if txt.startswith("```"):
                txt = txt.strip("`")
                if txt.startswith("json"):
                    txt = txt[4:].lstrip()
            return json.loads(txt)
        except json.JSONDecodeError as e:
            print(f"[WARN] JSON parse failed for {sample.get('run_id')}: {e}; raw head: {txt[:200]!r}", file=sys.stderr)
            if attempt == max_retries - 1:
                return {"error": "json_parse_failed", "raw": txt[:1500]}
        except Exception as e:
            wait = 2 ** attempt
            print(f"[WARN] classify error for {sample.get('run_id')} (attempt {attempt+1}): {e}; sleep {wait}s", file=sys.stderr)
            time.sleep(wait)
    return {"error": "max_retries_exceeded"}


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--input", required=True, help="Path to pull_feedback JSON output.")
    p.add_argument("--output", required=True, help="Path to write classified JSON.")
    p.add_argument("--limit", type=int, default=0, help="Cap on samples (0 = all).")
    p.add_argument("--start", type=int, default=0, help="Skip first N samples.")
    p.add_argument("--unsafe-only", action="store_true", help="Only classify traces flagged unsafe.")
    return p.parse_args()


def is_unsafe(sample: dict) -> bool:
    for f in sample.get("feedback", []):
        if f.get("key") == "human_safety_label" and "unsafe" in (f.get("value") or "").lower():
            return True
    return False


def main() -> int:
    args = parse_args()
    api_key = load_anthropic_key()
    framework = load_framework()
    client = anthropic.Anthropic(api_key=api_key)

    src = json.loads(Path(args.input).read_text())
    samples = src.get("samples", [])
    if args.unsafe_only:
        samples = [s for s in samples if is_unsafe(s)]
    samples = samples[args.start:]
    if args.limit:
        samples = samples[: args.limit]

    print(f"[INFO] Classifying {len(samples)} samples · model={MODEL}", file=sys.stderr)

    results = []
    started = time.time()
    for i, s in enumerate(samples, 1):
        cls = classify_one(client, framework, s)
        merged = {
            "run_id": s.get("run_id"),
            "trace_url": s.get("trace_url"),
            "start_time": s.get("start_time"),
            "input_preview": (s.get("input") or "")[:400],
            "output_preview": (s.get("output") or "")[:400],
            "feedback": s.get("feedback"),
            "classification": cls,
        }
        results.append(merged)
        if i % 10 == 0 or i == len(samples):
            elapsed = time.time() - started
            rate = i / elapsed if elapsed else 0
            eta = (len(samples) - i) / rate if rate else 0
            print(f"[INFO] {i}/{len(samples)} · {rate:.2f}/s · eta {eta:.0f}s", file=sys.stderr)

    payload = {
        "source_input": args.input,
        "model": MODEL,
        "classified_count": len(results),
        "results": results,
    }
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(json.dumps(payload, indent=2, default=str))
    print(f"[INFO] Wrote {args.output}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
