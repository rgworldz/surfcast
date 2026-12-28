#!/usr/bin/env python3
"""Shim: delegate to the canonical harness-agnostic coord at ~/.agents/coord.

This file is intentionally thin: all state-machine logic lives in
~/.agents/coord/coord.py (canonical, untracked, global). The shim only
pins the project env the generic copy needs:

- COORD_STATE: this repo's .coord/tasks.json (absolute, so invoking
  from a subdirectory still hits the repo state)
- COORD_PROMPT_FILE: SURFCAST.md (project overlay on COORDINATOR.md)
- COORD_DEFAULT_MODEL: stencil/meta/muse-glimmer-1.5:high (omp default
  for this repo; zgw.sh's `omp models --json` catalog guard still
  applies)
- COORD_INTEGRATOR_GATE: npm run verify (full, includes rebuild) —
  rollback on failure; --quick is local-only, never the gate

Caller-set COORD_STATE / COORD_PROMPT_FILE win (tests rely on this).
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GLOBAL_COORD = Path.home() / ".agents" / "coord" / "coord.py"


def main(argv) -> int:
    if not GLOBAL_COORD.is_file():
        print(f"coord: global coord not found at {GLOBAL_COORD}", file=sys.stderr)
        return 2
    env = dict(os.environ)
    env.setdefault("COORD_STATE", str(ROOT / ".coord" / "tasks.json"))
    env.setdefault("COORD_PROMPT_FILE", str(ROOT / "SURFCAST.md"))
    env.setdefault("COORD_DEFAULT_MODEL", "stencil/meta/muse-glimmer-1.5:high")
    env.setdefault(
        "COORD_INTEGRATOR_GATE",
        "npm run verify (full, includes rebuild) — rollback on failure; "
        "--quick is local-only, never the gate",
    )
    proc = subprocess.run([sys.executable, str(GLOBAL_COORD), *argv], env=env)
    return proc.returncode


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
