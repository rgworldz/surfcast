#!/usr/bin/env bash
# ZGW on Tern — coordinator spawns workers on demand.
#
#   scripts/zgw.sh start                         in a Tern pane, rename the current
#                                                tab to 👁️ ZGW and run the coordinator
#                                                here (no new session); if a ZGW tab
#                                                already exists, reuse it; outside
#                                                Tern, open a new "👁️ ZGW" session
#   scripts/zgw.sh spawn --run run-1 --task t1  ZGW calls this when work arrives:
#                                                claims the task, opens a role
#                                                tab (🔍 Research, 🕵️ Audit,
#                                                🛠️ Coding, 🔧 Integrator),
#                                                sends it the brief, records
#                                                the block id. The Integrator
#                                                tab is the only one allowed to
#                                                commit / push / run the gate.
#   scripts/zgw.sh ask --tab '🔍 Research'      read a worker tab (what is it doing?)
#   scripts/zgw.sh ask --run run-1              ZGW board for the run
#   scripts/zgw.sh stop                         close every worker tab, keep ZGW
#
# Workers are interactive omp tabs (not headless `omp -p`): ZGW can send
# follow-ups with `tern send` and read them with `tern capture`. A worker
# writes its result to .coord/results/<task>.md; ZGW then runs
# `python3 scripts/coord.py done ...` and `review ...`.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
SESSION="👁️ ZGW"
COORD="python3 scripts/coord.py"

usage() { echo "usage: $0 {start|spawn|ask|stop} [args]" >&2; exit 2; }

zgw_session_id() {
  # Prints the id of the first session holding a tab named '👁️ ZGW'
  # (the ZGW tab may live in any session, e.g. MacTern), or nothing.
  # 0 = found, 1 = no session holds the ZGW tab, 2 = tern ls output
  # cannot be parsed (caller must not guess). Tab name via env, never
  # interpolated: a quote in SESSION would break the embedded Python.
  ZGW_TAB="$SESSION" tern ls --json | ZGW_TAB="$SESSION" python3 -c "
import json, os, sys
try:
    sessions = json.load(sys.stdin)['sessions']
except Exception:
    sys.stderr.write('zgw: cannot parse tern ls output\n')
    sys.exit(2)
for s in sessions:
    if any(t.get('name') == os.environ['ZGW_TAB'] for t in s.get('tabs', [])):
        # id<TAB>name: tern addresses sessions by NAME, not numeric id
        # (tern new tab <id> is rejected), so callers need both.
        print(s['id'] + '\t' + (s.get('name') or ''))
        sys.exit(0)
sys.exit(1)
"
}

worker_tabs() {
  # Role tabs of every session holding a '👁️ ZGW' tab (the ZGW tab may
  # live in any session, e.g. MacTern — never assume it is the session
  # named '👁️ ZGW').
  ZGW_TAB="$SESSION" tern ls --json | ZGW_TAB="$SESSION" python3 -c "
import json, os, sys
try:
    sessions = json.load(sys.stdin)['sessions']
except Exception:
    sys.stderr.write('zgw: cannot parse tern ls output\n')
    sys.exit(2)
for s in sessions:
    if not any(t.get('name') == os.environ['ZGW_TAB'] for t in s.get('tabs', [])):
        continue
    for t in s.get('tabs', []):
        name = t.get('name') or ''
        # Role tabs only: 🔍 Research, 🕵️ Audit, 🛠️ Coding (👷 Worker fallback,
        # 🔧 Integrator — commit/gate owner, closed by `stop` like the rest).
        if name in ('🔍 Research', '🕵️ Audit', '🛠️ Coding', '👷 Worker', '🔧 Integrator'):
            for b in t.get('blocks', []):
                print(name, b['id'])
"
}

model_resolvable() {
  # 0 = the model is in `omp models --json`, or the catalog cannot be
  # checked at all (omp missing / unparseable: do not block spawn, the
  # tern spawn below surfaces the real error). 1 = catalog readable and
  # the model (effort suffix like :high stripped via selector prefix)
  # is not listed. Providers appear only when their key is set, e.g.
  # deepseek needs DEEPSEEK_API_KEY, so a bad --model must fail here,
  # before claim, not as a dead tab on a claimed task.
  local model="$1" catalog
  catalog="$(omp models --json 2>/dev/null)" || return 0
  [ -n "$catalog" ] || return 0
  printf '%s' "$catalog" | MODEL="$model" python3 -c "
import json, os, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
want = os.environ['MODEL']
for m in data.get('models', []):
    sel = m.get('selector', '')
    if sel and (want == sel or want.startswith(sel + ':')):
        sys.exit(0)
sys.exit(1)
"
}

cmd_start() {
  local workers=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --workers) workers="$2"; shift 2 ;;
      *) usage ;;
    esac
  done
  # Reuse any session already holding the ZGW tab (e.g. MacTern); only
  # create a new session named '👁️ ZGW' when no session holds it.
  local session_id="" session_rc=0
  session_id="$(zgw_session_id)" || session_rc=$?
  if [ "$session_rc" -eq 0 ] && [ -n "$session_id" ]; then
    echo "ZGW tab '$SESSION' already open in session ${session_id%%$'\t'*} — no new session created"
    return 0
  fi
  if [ "$session_rc" -ne 1 ]; then
    echo "cannot check for the session holding the ZGW tab (tern ls failed)" >&2
    exit 1
  fi
  local zgw_block_id zgw_model zgw_prompt
  # Coordinator model and rules: single source of truth in coord.py / SURFCAST.md,
  # never hard-coded here. Fail if coord.py is unreadable rather than guess.
  zgw_model="$($COORD coordinator-model)" || {
    echo "start failed: cannot read coordinator model from coord.py" >&2
    exit 1
  }
  zgw_prompt="$($COORD prompt)" || {
    echo "start failed: cannot read coordinator rules from SURFCAST.md" >&2
    exit 1
  }
  # In a Tern pane, rename this pane's tab in place and become the
  # coordinator here: no new session, no new tab. The ZGW-tab check above
  # already returned when one exists, so this never creates a second
  # 👁️ ZGW tab. Outside Tern (TERN_PANE unset), fall through to a new
  # session below. Fetch model/prompt first so a dead coord never leaves
  # a renamed shell behind.
  if [ -n "${TERN_PANE:-}" ]; then
    tern rename "$TERN_PANE" "$SESSION" || {
      echo "start failed: tern rename '$SESSION' failed for pane $TERN_PANE" >&2
      exit 1
    }
    echo "ZGW tab '$SESSION' renamed in place (pane $TERN_PANE) — no new session created"
    echo "Workers are spawned on demand: scripts/zgw.sh spawn --run <id> --task <id>"
    if [ "$workers" -gt 0 ]; then
      echo "note: --workers ignored; spawn is on demand only"
    fi
    exec omp --no-session --model "$zgw_model" "$zgw_prompt"
  fi
  zgw_block_id="$(tern new session "$SESSION" --keep-open --cwd "$PWD" -- \
    omp --no-session --model "$zgw_model" "$zgw_prompt")"
  if [ -z "$zgw_block_id" ]; then
    echo "start failed: tern new session for '$SESSION' returned no block id" >&2
    exit 1
  fi
  echo "👁️ ZGW tab: block $zgw_block_id (session $SESSION)"
  echo "Workers are spawned on demand: scripts/zgw.sh spawn --run <id> --task <id>"
  if [ "$workers" -gt 0 ]; then
    echo "note: --workers ignored; spawn is on demand only"
  fi
}

cmd_spawn() {
  local RUN="" TASK="" WORKER="" DRY=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --run) RUN="$2"; shift 2 ;;
      --task) TASK="$2"; shift 2 ;;
      --worker) WORKER="$2"; shift 2 ;;
      --dry-run) DRY=1; shift ;;
      *) usage ;;
    esac
  done
  [ -n "$RUN" ] && [ -n "$TASK" ] || usage
  # TASK becomes a .coord/briefs path; a slash or .. would escape it.
  case "$TASK" in */*|*..*) echo "invalid task id '$TASK'" >&2; exit 2 ;; esac
  WORKER="${WORKER:-worker-$TASK}"
  if [ "$DRY" = 1 ]; then
    # Dry-run changes no state: no claim, no brief, no tab.
    echo "# dry-run: plan only, no state changed"
    echo "tern new tab <name of the session holding the 👁️ ZGW tab> --keep-open --cwd $PWD -- omp --no-session --model <role model> '<brief>'"
    echo "# then: $COORD claim --run $RUN --task $TASK --worker $WORKER"
    echo "#       $COORD brief --run $RUN --task $TASK  (written to .coord/briefs/$TASK.prompt)"
    echo "#       $COORD pane --run $RUN --task $TASK --pane <block id from tern>"
    return 0
  fi
  # Workers go into the session holding the ZGW tab, resolved by id
  # (names are not unique). Resolve before any coord mutation so a
  # missing/unparseable tern state never orphans a claim.
  # Harness argv comes from `coord.py dispatch` (prints argv only); the
  # model/catalog guard below stays omp-specific because it is the
  # `omp models --json` catalog check, not coord logic.
  local session_id="" session_rc=0
  session_id="$(zgw_session_id)" || session_rc=$?
  if [ "$session_rc" -eq 2 ]; then
    echo "cannot check for the session holding the ZGW tab (tern ls failed)" >&2
    exit 1
  fi
  if [ "$session_rc" -ne 0 ] || [ -z "$session_id" ]; then
    echo "no session holds a '$SESSION' tab; run scripts/zgw.sh start first" >&2
    exit 1
  fi
  local session_name="${session_id#*$'\t'}"
  session_id="${session_id%%$'\t'*}"
  if [ -z "$session_name" ]; then
    echo "session holding the '$SESSION' tab is unnamed; tern addresses sessions by name" >&2
    exit 1
  fi
  # Role and model are read-only and need no status, so fetch them before
  # claim: a failure must not orphan a claimed (running) task. Claim comes
  # next: coord.py brief requires `running`, and claim also enforces
  # queued status and deps.
  local role tab_name model
  role="$($COORD role --run "$RUN" --task "$TASK")"
  model="$($COORD model --run "$RUN" --task "$TASK")"
  if [ "$model" != "harness-default" ] && ! model_resolvable "$model"; then
    echo "spawn failed: model '$model' is not in the omp catalog (provider key unset? e.g. DEEPSEEK_API_KEY); task $TASK left queued" >&2
    exit 1
  fi
  case "$role" in
    Research)   tab_name="🔍 Research" ;;
    Audit)      tab_name="🕵️ Audit" ;;
    Coding)     tab_name="🛠️ Coding" ;;
    Integrator) tab_name="🔧 Integrator" ;;
    *)          tab_name="👷 Worker" ;;
  esac
  $COORD claim --run "$RUN" --task "$TASK" --worker "$WORKER"
  local brief
  brief="$($COORD brief --run "$RUN" --task "$TASK")" || {
    echo "spawn failed: coord brief for $TASK failed after claim" >&2
    $COORD block --run "$RUN" --task "$TASK" --reason "coord brief failed after claim" || true
    exit 1
  }
  mkdir -p .coord/briefs .coord/results
  printf '%s\n' "$brief" > ".coord/briefs/$TASK.prompt"
  local dispatch_argv block_id
  dispatch_argv="$($COORD dispatch --run "$RUN" --task "$TASK" --harness omp)" || {
    echo "spawn failed: coord dispatch for $TASK failed after claim" >&2
    $COORD block --run "$RUN" --task "$TASK" --reason "coord dispatch failed after claim" || true
    exit 1
  }
  # dispatch prints argv + ` < brief`; strip the redirect and re-parse so
  # the brief is passed as an argument (tern new tab takes the command
  # verbatim, not a stdin redirect).
  dispatch_argv="${dispatch_argv% < *}"
  block_id="$(tern new tab "$session_name" --keep-open --cwd "$PWD" -- $dispatch_argv "$(cat ".coord/briefs/$TASK.prompt")")" || block_id=""
  if [ -z "$block_id" ]; then
    echo "spawn failed: tern new tab for $TASK returned no block id" >&2
    $COORD block --run "$RUN" --task "$TASK" --reason "tern new tab failed: no block id (tab $tab_name never opened)" || true
    exit 1
  fi
  tern rename "$session_name/$block_id" "$tab_name" || true
  $COORD pane --run "$RUN" --task "$TASK" --pane "$block_id"
  echo "$tab_name (block $block_id) spawned for $TASK (run $RUN)"
  echo "ZGW: read it with: scripts/zgw.sh ask --tab '$tab_name'"
  if [ "$role" = "Integrator" ]; then
    echo "integrator: integrates the reviewed diffs, commits, and runs npm run verify (full, includes rebuild); write result to .coord/results/$TASK.md, then coordinator marks done"
  else
    echo "worker: write result to .coord/results/$TASK.md, then ZGW marks done + review"
  fi
}

cmd_ask() {
  local TAB="" RUN=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --tab) TAB="$2"; shift 2 ;;
      --run) RUN="$2"; shift 2 ;;
      *) usage ;;
    esac
  done
  if [ -n "$RUN" ]; then
    $COORD board --run "$RUN"
    return 0
  fi
  [ -n "$TAB" ] || usage
  # worker_tabs prints "<tab name> <block id>": strip the last field and
  # compare the remaining name exactly (emoji bytes make length math wrong).
  local block_id
  block_id="$(TAB_NAME="$TAB" worker_tabs | TAB_NAME="$TAB" python3 -c "
import os, sys
want = os.environ['TAB_NAME']
for line in sys.stdin:
    name, _, bid = line.rpartition(' ')
    if name == want:
        print(bid)
        break
")" || {
    echo "zgw: cannot list worker tabs (tern ls failed)" >&2
    exit 1
  }
  [ -n "$block_id" ] || { echo "no tab named '$TAB' in session $SESSION" >&2; exit 1; }
  echo "=== $TAB (block $block_id) ==="
  tern capture --surfaces "$block_id" | tail -40
}

cmd_stop() {
  # worker_tabs prints "<name> <block_id>": take the last field as the id.
  local tabs
  tabs="$(worker_tabs)" || {
    echo "zgw: cannot list worker tabs (tern ls failed)" >&2
    exit 1
  }
  local count=0 failed=0 block
  while read -r _line; do
    block="${_line##* }"
    [ -n "$block" ] || continue
    if tern close "$block"; then
      count=$((count + 1))
    else
      echo "warning: failed to close block $block" >&2
      failed=$((failed + 1))
    fi
  done <<< "$tabs"
  echo "closed $count worker tab(s); ZGW tab kept open"
  if [ "$failed" -gt 0 ]; then
    echo "warning: $failed close(s) failed" >&2
    exit 1
  fi
  # Worker tabs are closed, but coord state still says running: ZGW must
  # block or done them, not leave them dispatched to a closed pane.
  echo "note: tasks stay 'running' in coord state until ZGW blocks or dones them"
}

case "${1:-}" in
  start) shift; cmd_start "$@" ;;
  spawn) shift; cmd_spawn "$@" ;;
  ask) shift; cmd_ask "$@" ;;
  stop) cmd_stop ;;
  *) usage ;;
esac
