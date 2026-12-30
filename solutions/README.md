# Solutions — self-check and fallback only

Reference artifacts for every AI-generated file this lab asks you to build.
None of this is loaded by Cursor or required by the running pipeline — it
exists only for you to compare against, or fall back to if you're short on
time.

## How to use this folder

1. Build your own version first, following the lab steps. Don't open the
   matching file here before that.
2. Once yours is done, diff it against the matching reference:
   - `rules/devops-lab-guardrails.mdc` — Section 1
   - `pipeline-insights/mcpTools.js` — Section 2 (runs on your own machine)
   - `pipeline-insights/cluster-bridge.js` — Section 2 (runs inside your Codespace)
   - `triage-agent/agent.py` — Section 3
   - `skills/iac-pr-reviewer/SKILL.md` — Extended Activity E1
3. Look for gaps, not exact wording. A missing constraint (a hard rule your
   version only hints at in prose) is the thing worth fixing — different
   phrasing is fine.
4. Iterate on your own file, then re-run whatever it drives (the MCP
   server, the agent, the Skill) and confirm the fix actually changes
   behavior.

## Fallback: the project rule

`rules/devops-lab-guardrails.mdc` can be dropped straight into
`.cursor/rules/` as a working fallback, not just a comparison reference. If
you use it as a fallback rather than writing your own, still run the
refusal test from Section 1 so you've seen the guardrail actually work.

## Fallback code: the pipeline-insights MCP server (Section 2)

`pipeline-insights/mcpTools.js` is a complete, tested reference
implementation of all seven tools — not just a planning doc. If you're
genuinely out of time, copy it into `pipeline-insights/`, `npm install
@modelcontextprotocol/sdk zod js-yaml` there, and add a small entry point
that calls `createMcpTransport()` on a `POST /mcp` route (see the file's own
header comment for the exact wiring) rather than skipping the exercise
entirely. This server, and everything else in `pipeline-insights/` except
`cluster-bridge.js`, runs on **your own machine** — never inside the
Codespace.

`pipeline-insights/cluster-bridge.js` is a separate, complete reference too
— a single dependency-free file. It's the one thing that runs **inside your
Codespace** instead: drag just this file there and start it with
`node cluster-bridge.js`, then `gh codespace ports forward 7070:7070` from
your own machine to reach it.

Every tool shells out to `git`/`gh` (the three GitHub tools and the two
state-changing ones) or reads `live-state/source.json` to decide whether to
fetch `cluster-bridge.js`'s real cluster state or fall back to a committed
snapshot fixture (`get_live_cluster_state`, `diff_iac_drift`) — nothing is
mocked by default, and nothing silently falls back without you choosing it
via `scripts/set-cluster-source.js`. `get_latest_run_summary`,
`get_test_report_summary` and the `retry`/`dependency-pin` push in
`apply_safe_remediation` need a real GitHub remote with at least one Actions
run; `get_live_cluster_state` and `diff_iac_drift` need either
`cluster-bridge.js` reachable (real cluster, Section 1-2) or the file
fallback switched on; the local half of `apply_safe_remediation`
(`dependency-pin`) works against the working tree alone.

## Fallback code: the Python triage agent (Section 3)

`triage-agent/agent.py` is a complete reference for the second host built in
Section 3 — pure Python, with only the MCP server URL
(`http://localhost:8090/mcp`) baked in. If you're genuinely out of time,
copy it into `triage-agent/` (bring your own `.env` with `XAI_API_KEY` — it's
never included here) rather than skipping the exercise entirely.
`requirements.txt` in that folder lists the exact dependencies.

## Fallback: the IaC PR review Skill (Extended Activity E1)

`skills/iac-pr-reviewer/SKILL.md` can be dropped straight into
`.cursor/skills/iac-pr-reviewer/SKILL.md` as a working fallback.
