import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ZGW = ROOT / "scripts" / "zgw.sh"

# No ZGW tab anywhere; sessions use a non-ZGW session name on purpose.
NO_ZGW_LS = {"sessions": [{"id": "s1", "tabs": [
    {"name": "shell", "blocks": [{"id": "b1"}]}]}]}
# A ZGW tab already exists in some session (not necessarily this pane's).
WITH_ZGW_LS = {"sessions": [{"id": "s9", "tabs": [
    {"name": "👁️ ZGW", "blocks": [{"id": "b9"}]}]}]}

TERN_STUB = """#!/usr/bin/env bash
printf 'tern %s\\n' "$*" >> "$TERN_LOG"
case "${1:-} ${2:-}" in
  "ls --json")
    if [ -n "${TERN_STATEFUL:-}" ]; then
      # Stateful: tab is ZGW once a rename recorded it, else unnamed.
      if [ -f "$TERN_STATE" ]; then
        printf '%s\\n' '{"sessions":[{"id":"s1","name":"MacTern","tabs":[{"name":"👁️ ZGW","blocks":[{"id":"pane-42"}]}]}]}'
      else
        printf '%s\\n' '{"sessions":[{"id":"s1","name":"MacTern","tabs":[{"name":null,"blocks":[{"id":"pane-42"}]}]}]}'
      fi
    else
      printf '%s\\n' "$TERN_LS_JSON"
    fi
    ;;
  "new session")
    printf 'block-new-session\\n'
    ;;
  "new tab")
    # Real tern: sessions are addressed by NAME, a numeric id is rejected.
    case "${3:-}" in
      ''|*[!0-9]*) printf 'block-worker\\n' ;;
      *) echo "tern new: no session is called \\`${3}\\`" >&2; exit 1 ;;
    esac
    ;;
  rename*)
    if [ -n "${TERN_STATEFUL:-}" ] && [ "${TERN_RENAME_RC:-0}" = 0 ]; then
      : > "$TERN_STATE"
    fi
    exit "${TERN_RENAME_RC:-0}"
    ;;
  *)
    exit 0
    ;;
esac
"""

OMP_STUB = """#!/usr/bin/env bash
printf 'omp %s\\n' "$*" >> "$TERN_LOG"
"""

# Stands in for scripts/coord.py: the only subcommands cmd_start reads.
COORD_STUB = """#!/usr/bin/env python3
import sys
a = sys.argv[1:]
if a == ["coordinator-model"]:
    print("stub/model:high")
elif a == ["prompt"]:
    print("stub prompt")
elif a[:1] == ["role"]:
    print("Coding")
elif a[:1] == ["model"]:
    print("harness-default")
elif a[:1] == ["brief"]:
    print("stub brief")
elif a[:1] == ["dispatch"]:
    print("omp --no-session --model stub/model < brief")
elif a[:1] in (["claim"], ["pane"]):
    pass
else:
    sys.exit(2)
"""


class ZgwStartTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        # zgw.sh does `cd "$(git rev-parse --show-toplevel)"`, so the
        # harness must be a git repo containing a copy of scripts/zgw.sh.
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        scripts = self.root / "scripts"
        scripts.mkdir()
        shutil.copy(ZGW, scripts / "zgw.sh")
        Path(scripts / "coord.py").write_text(COORD_STUB)
        bin_dir = self.root / "bin"
        bin_dir.mkdir()
        for name, body in (("tern", TERN_STUB), ("omp", OMP_STUB)):
            path = bin_dir / name
            path.write_text(body)
            path.chmod(0o755)
        self.tern_log = self.root / "tern.log"
        self.tern_log.touch()

    def tearDown(self):
        self.tmp.cleanup()

    def run_start(self, *, ls, pane=""):
        env = dict(os.environ)
        env["PATH"] = f"{self.root / 'bin'}{os.pathsep}{env['PATH']}"
        env["TERN_LOG"] = str(self.tern_log)
        env["TERN_LS_JSON"] = json.dumps(ls)
        if pane:
            env["TERN_PANE"] = pane
        else:
            env.pop("TERN_PANE", None)
        return subprocess.run(
            ["bash", "scripts/zgw.sh", "start"], cwd=self.root,
            capture_output=True, text=True, env=env)

    def calls(self):
        return self.tern_log.read_text().splitlines()

    def test_rename_current_pane_in_place_no_new_session(self):
        proc = self.run_start(ls=NO_ZGW_LS, pane="pane-42")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        calls = self.calls()
        # The invoking pane's tab is renamed to the ZGW tab name, and omp
        # is exec'd in the same pane (the stub omp records itself).
        self.assertIn("tern rename pane-42 👁️ ZGW", calls)
        self.assertIn("omp --no-session --model stub/model:high stub prompt", calls)
        self.assertFalse(any(c.startswith("tern new session") for c in calls),
                         calls)
        self.assertIn("renamed in place", proc.stdout)

    def test_no_tern_pane_falls_back_to_new_session(self):
        proc = self.run_start(ls=NO_ZGW_LS, pane="")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        calls = self.calls()
        self.assertIn(
            "tern new session 👁️ ZGW --keep-open --cwd "
            f"{os.path.realpath(self.root)} -- omp --no-session --model stub/model:high stub prompt",
            calls)
        self.assertFalse(any(c.startswith("tern rename") for c in calls), calls)
        self.assertFalse(any(c.startswith("omp ") for c in calls), calls)

    def test_existing_zgw_tab_reused_never_renames(self):
        proc = self.run_start(ls=WITH_ZGW_LS, pane="pane-42")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("already open", proc.stdout)
        calls = self.calls()
        self.assertFalse(any(c.startswith("tern rename") for c in calls), calls)
        self.assertFalse(any(c.startswith("tern new session") for c in calls), calls)
        self.assertFalse(any(c.startswith("omp ") for c in calls), calls)

    def test_second_start_reuses_after_rename(self):
        # Rename (first start) makes the tab visible to `tern ls` via the
        # stateful stub, so the second start must reuse, not rename again.
        env = dict(os.environ)
        env["PATH"] = f"{self.root / 'bin'}{os.pathsep}{env['PATH']}"
        env["TERN_LOG"] = str(self.tern_log)
        env["TERN_PANE"] = "pane-42"
        env["TERN_STATEFUL"] = "1"
        env["TERN_STATE"] = str(self.root / "tern.state")
        for _ in range(2):
            proc = subprocess.run(["bash", "scripts/zgw.sh", "start"],
                                  cwd=self.root, capture_output=True, text=True, env=env)
            self.assertEqual(proc.returncode, 0, proc.stderr)
        calls = self.calls()
        self.assertEqual(sum(1 for c in calls if c.startswith("tern rename")), 1, calls)
        self.assertIn("already open", proc.stdout)
        self.assertEqual(sum(1 for c in calls if c.startswith("omp ")), 1, calls)

    def test_spawn_uses_session_name_not_numeric_id(self):
        # Real tern rejects `tern new tab <numeric id>`; spawn must use the
        # session NAME from `tern ls --json` (old code used the id).
        ls = {"sessions": [{"id": "s9", "name": "MacTern", "tabs": [
            {"name": "👁️ ZGW", "blocks": [{"id": "b9"}]}]}]}
        env = dict(os.environ)
        env["PATH"] = f"{self.root / 'bin'}{os.pathsep}{env['PATH']}"
        env["TERN_LOG"] = str(self.tern_log)
        env["TERN_LS_JSON"] = json.dumps(ls)
        proc = subprocess.run(["bash", "scripts/zgw.sh", "spawn", "--run", "run-1",
                               "--task", "t1"], cwd=self.root,
                              capture_output=True, text=True, env=env)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        calls = self.calls()
        self.assertIn("tern new tab MacTern --keep-open --cwd "
                      f"{os.path.realpath(self.root)} -- omp --no-session --model stub/model stub brief", calls)
        self.assertIn("tern rename MacTern/block-worker 🛠️ Coding", calls)
        self.assertIn("🛠️ Coding (block block-worker) spawned for t1", proc.stdout)

    def test_rename_failure_exits_before_exec(self):
        env_pane = self.run_start(ls=NO_ZGW_LS, pane="pane-42")
        self.assertEqual(env_pane.returncode, 0)  # sanity: harness works
        self.tern_log.write_text("")
        env = dict(os.environ)
        env["PATH"] = f"{self.root / 'bin'}{os.pathsep}{env['PATH']}"
        env["TERN_LOG"] = str(self.tern_log)
        env["TERN_LS_JSON"] = json.dumps(NO_ZGW_LS)
        env["TERN_PANE"] = "pane-42"
        env["TERN_RENAME_RC"] = "1"
        proc = subprocess.run(["bash", "scripts/zgw.sh", "start"], cwd=self.root,
                              capture_output=True, text=True, env=env)
        self.assertEqual(proc.returncode, 1, proc.stdout)
        self.assertIn("start failed: tern rename", proc.stderr)
        # exec never happened: omp was not launched in the pane.
        self.assertFalse(any(c.startswith("omp ") for c in self.calls()), self.calls())


if __name__ == "__main__":
    unittest.main()
