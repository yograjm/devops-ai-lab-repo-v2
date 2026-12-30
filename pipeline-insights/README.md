# pipeline-insights/

Empty to start. In **Section 2** you build two things here, both with
Cursor on your own machine:

1. **`mcpTools.js` + a small entry point** -- the actual MCP server, run on
   YOUR OWN MACHINE (never inside the Codespace), giving the triage agent
   its seven tools:

- `get_latest_run_summary` -- read-only
- `get_recent_commits_and_prs` -- read-only
- `get_test_report_summary` -- read-only
- `get_live_cluster_state` -- read-only, reads the cluster's live state
- `diff_iac_drift` -- read-only, reads the cluster's live state
- `apply_safe_remediation` -- state-changing, requires `confirmed: true`
- `open_fix_pr` -- state-changing, requires `confirmed: true`

Served over Streamable HTTP at `http://localhost:8090/mcp`, same transport
pattern as the Backend lab's MCP server. Reuse `scripts/live-cluster-state.js`'s
`getLiveClusterState()` and `scripts/check-iac-drift.js`'s `computeDrift()`
exports for the two cluster tools rather than reimplementing them -- there
must be one source of truth for "what does the cluster actually look like."

2. **`cluster-bridge.js`** -- a single, dependency-free file that does NOT
   run here. Build it with Cursor like everything else, then drag just this
   one file into your Codespace's Explorer and run it there with
   `node cluster-bridge.js` -- it's the only thing in this lab that actually
   calls `minikube kubectl --`, because minikube only exists inside your
   Codespace. Reach it from your own machine with
   `gh codespace ports forward 7070:7070`, a private authenticated tunnel
   (no public URL needed).

Needs `gh auth status` already signed in (pre-lab setup) for the GitHub-
dependent tools. `get_live_cluster_state`/`diff_iac_drift` read
`live-state/source.json` to decide whether to fetch `cluster-bridge.js`'s
real cluster state (default) or fall back to a committed JSON fixture if
your Codespace or minikube isn't cooperating -- see
`scripts/set-cluster-source.js`.

See `solutions/README.md` if you're short on time.
