import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHIM = ROOT / "scripts" / "coord.py"
GLOBAL = Path.home() / ".agents" / "coord" / "coord.py"


def run_shim(*args, state, expect=0, extra_env=None):
    env = dict(os.environ)
    # Caller-set env wins in the shim; clear the pinning keys so the
    # shim's defaults are what gets tested (except the explicit state).
    for k in ("COORD_STATE", "COORD_PROMPT_FILE", "COORD_DEFAULT_MODEL",
              "COORD_INTEGRATOR_GATE"):
        env.pop(k, None)
    env["COORD_STATE"] = str(state)
    if extra_env:
        env.update(extra_env)
    proc = subprocess.run([sys.executable, str(SHIM), *args],
                          capture_output=True, text=True, env=env)
    if expect is not None and proc.returncode != expect:
        raise AssertionError(f"{args} -> rc={proc.returncode}\n{proc.stdout}\n{proc.stderr}")
    return proc


class ShimTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.state = Path(self.tmp.name) / "tasks.json"
        run_shim("init", "--id", "run-1", "--title", "shim run", state=self.state)

    def tearDown(self):
        self.tmp.cleanup()

    def test_delegates_to_global_coord(self):
        self.assertTrue(GLOBAL.is_file(), "global coord missing")
        self.assertIn("~/.agents", SHIM.read_text())
        proc = run_shim("list", "--run", "run-1", state=self.state)
        self.assertEqual(proc.returncode, 0)

    def test_default_model_is_glimmer_via_shim(self):
        run_shim("add", "--run", "run-1", "--task", "t1", "--title", "t1",
                 "--files", "a.ts", "--agent", "general", state=self.state)
        proc = run_shim("model", "--run", "run-1", "--task", "t1", state=self.state)
        self.assertEqual(proc.stdout.strip(), "stencil/meta/muse-glimmer-1.5:high")
        proc = run_shim("coordinator-model", state=self.state)
        self.assertEqual(proc.stdout.strip(), "stencil/meta/muse-glimmer-1.5:high")

    def test_caller_coord_state_wins(self):
        # The shim must not override an explicit COORD_STATE: a run that
        # exists only in the caller's state must be visible, and the
        # shim's repo-default state must not be consulted instead.
        only_here = Path(self.tmp.name) / "caller-only.json"
        run_shim("init", "--id", "caller-only-run", "--title", "caller only",
                 state=only_here)
        proc = run_shim("list", "--run", "caller-only-run", state=only_here)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        # Same call against a state that lacks the run must fail, proving
        # the lookup used the caller's file, not the shim default.
        empty = Path(self.tmp.name) / "empty.json"
        proc = run_shim("list", "--run", "caller-only-run", state=empty, expect=2)
        self.assertIn("unknown run", proc.stderr)

    def test_prompt_returns_repo_SURNCAST_md(self):
        proc = run_shim("prompt", state=self.state)
        self.assertEqual(proc.stdout, (ROOT / "SURFCAST.md").read_text())
        self.assertIn("npm run verify", proc.stdout)

    def test_integrator_brief_carries_project_gate(self):
        run_shim("add", "--run", "run-1", "--task", "t1", "--title", "t1",
                 "--files", "a.ts", "--agent", "general", state=self.state)
        run_shim("add", "--run", "run-1", "--task", "integrate", "--title", "Integrate",
                 "--files", "", "--deps", "t1", "--agent", "general",
                 "--role", "Integrator", state=self.state)
        run_shim("claim", "--run", "run-1", "--task", "t1", "--worker", "w1", state=self.state)
        result = Path(self.tmp.name) / "t1.md"
        result.write_text("# t1\nok\n")
        run_shim("done", "--run", "run-1", "--task", "t1",
                 "--result", str(result), state=self.state)
        run_shim("claim", "--run", "run-1", "--task", "integrate",
                 "--worker", "w1", state=self.state)
        proc = run_shim("brief", "--run", "run-1", "--task", "integrate", state=self.state)
        self.assertIn("npm run verify", proc.stdout)
        self.assertIn("--quick is local-only, never the gate", proc.stdout)
        self.assertIn("stencil/meta/muse-glimmer-1.5:high", proc.stdout)

    def test_gitignore_ignores_coord_state(self):
        self.assertIn(".coord/", (ROOT / ".gitignore").read_text().splitlines())

    def test_missing_global_coord_is_clean_error(self):
        # Simulate absence by pointing HOME at an empty dir.
        fake_home = Path(self.tmp.name) / "no-home"
        fake_home.mkdir()
        env = dict(os.environ)
        env["COORD_STATE"] = str(self.state)
        env["HOME"] = str(fake_home)
        proc = subprocess.run([sys.executable, str(SHIM), "list", "--run", "run-1"],
                              capture_output=True, text=True, env=env)
        self.assertEqual(proc.returncode, 2)
        self.assertIn("global coord not found", proc.stderr)
        self.assertNotIn("Traceback", proc.stderr)


if __name__ == "__main__":
    unittest.main()
