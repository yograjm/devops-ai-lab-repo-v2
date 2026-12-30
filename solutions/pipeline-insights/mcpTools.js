// REFERENCE IMPLEMENTATION ONLY -- Section 2.
//
// Drop this file into pipeline-insights/ and start it with a small entry
// point (see pipeline-insights/README.md for the exact wiring, same
// stateless Streamable HTTP pattern as the Backend lab's MCP server). Runs
// on YOUR OWN MACHINE, not inside the Codespace -- the three GitHub tools
// and both state-changing tools need your local git/gh working tree.
//
//   npm install @modelcontextprotocol/sdk zod js-yaml
//
// Needs `gh auth status` already signed in, and must run from inside a
// clone of this repo -- every tool shells out to git/gh via execFileSync,
// not a shell string, so no argument gets reinterpreted.
// get_latest_run_summary, get_recent_commits_and_prs and
// apply_safe_remediation's "retry" action all need a real GitHub remote
// with at least one Actions run -- they will error clearly ("No workflow
// runs found...") against a repo that hasn't been pushed yet.
// get_live_cluster_state and diff_iac_drift never touch minikube directly
// -- this machine doesn't have it installed. They call
// scripts/live-cluster-state.js, which either fetches cluster-bridge.js
// running inside your Codespace (the real path, reached via
// `gh codespace ports forward`) or reads the file-based fallback
// (live-state/snapshot.json), depending on live-state/source.json -- see
// scripts/set-cluster-source.js. The "dependency-pin" remediation works
// against the local working tree alone and needs neither a remote nor a
// cluster.
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { z } = require('zod');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const { computeDrift } = require(path.join(REPO_ROOT, 'scripts', 'check-iac-drift'));
const { getLiveClusterState } = require(path.join(REPO_ROOT, 'scripts', 'live-cluster-state'));

const SAFE_ACTIONS = ['retry', 'dependency-pin', 'cache-clear'];

function gh(args) {
  return execFileSync('gh', args, { cwd: REPO_ROOT, encoding: 'utf8' });
}

function git(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' });
}

function currentBranch() {
  return git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
}

// Every tool below either reads local fixture files directly (IaC drift)
// or shells out to the same git/gh commands a human would run by hand --
// no tool recomputes pipeline state from first principles, and no tool
// silently retries past its safelist.
function buildServer() {
  const server = new McpServer({ name: 'pipeline-insights', version: '1.0.0' });

  server.registerTool(
    'get_latest_run_summary',
    {
      description:
        'Read-only. Returns the latest GitHub Actions run on the current branch: run id, status, conclusion, the failing step name (if any) and a log excerpt for it.',
      inputSchema: {},
    },
    async () => {
      const branch = currentBranch();
      const runs = JSON.parse(
        gh(['run', 'list', '--branch', branch, '--limit', '1', '--json', 'databaseId,status,conclusion,displayTitle'])
      );
      if (runs.length === 0) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: `No workflow runs found for branch ${branch}.` }) }] };
      }
      const run = runs[0];
      let logExcerpt = '(run has no failed steps yet, or is still in progress)';
      try {
        logExcerpt = gh(['run', 'view', String(run.databaseId), '--log-failed']).slice(0, 4000);
      } catch (e) {
        // gh exits non-zero when there's nothing failed to show -- not a tool error.
      }
      const result = {
        runId: run.databaseId,
        branch,
        status: run.status,
        conclusion: run.conclusion,
        title: run.displayTitle,
        logExcerpt,
      };
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    }
  );

  server.registerTool(
    'get_recent_commits_and_prs',
    {
      description: 'Read-only. Returns the last 5 commits on the current branch and any open pull request for it.',
      inputSchema: {},
    },
    async () => {
      const branch = currentBranch();
      const recentCommits = git(['log', '-5', '--pretty=format:%h %s']).split('\n').filter(Boolean);
      let openPullRequests = [];
      try {
        openPullRequests = JSON.parse(gh(['pr', 'list', '--head', branch, '--json', 'number,title,url,state']));
      } catch (e) {
        // No PR yet for this branch -- an empty list, not an error.
      }
      return { content: [{ type: 'text', text: JSON.stringify({ branch, recentCommits, openPullRequests }) }] };
    }
  );

  server.registerTool(
    'get_test_report_summary',
    {
      description:
        "Read-only. Returns the latest run's unit-test step log excerpt, for parsing pass/fail counts and failing test names.",
      inputSchema: {},
    },
    async () => {
      const branch = currentBranch();
      const runs = JSON.parse(gh(['run', 'list', '--branch', branch, '--limit', '1', '--json', 'databaseId']));
      if (runs.length === 0) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: `No workflow runs found for branch ${branch}.` }) }] };
      }
      let log = '';
      try {
        log = gh(['run', 'view', String(runs[0].databaseId), '--log', '--job', 'build-test-deploy']);
      } catch (e) {
        log = '(log unavailable)';
      }
      const testStepLog = log
        .split('\n')
        .filter((line) => /Run unit tests|jest|Tests:/i.test(line))
        .join('\n')
        .slice(0, 4000);
      return { content: [{ type: 'text', text: JSON.stringify({ testStepLog }) }] };
    }
  );

  server.registerTool(
    'get_live_cluster_state',
    {
      description:
        'Read-only. Returns the current state of stay-digest-service\'s Deployment and Pods -- desired vs. available replica counts, resource limits, the feature-flag env value, and each pod\'s phase/readiness. Reads from your Codespace\'s real cluster via cluster-bridge.js by default, or from the file-based fallback if live-state/source.json is set to "file". Call this when you need more than a single diff -- e.g. to explain why a rollout hasn\'t gone Ready yet.',
      inputSchema: {},
    },
    async () => {
      const state = await getLiveClusterState();
      return { content: [{ type: 'text', text: JSON.stringify(state) }] };
    }
  );

  server.registerTool(
    'diff_iac_drift',
    {
      description:
        'Read-only. Compares the declared Kubernetes manifest under iac/k8s/ against the cluster\'s live state (the same source get_live_cluster_state reads), and returns any mismatched fields. Call this on every investigation, not only when a drift-shaped failure is suspected -- it is cheap and rules drift in or out either way.',
      inputSchema: {},
    },
    async () => {
      const driftFindings = await computeDrift();
      return { content: [{ type: 'text', text: JSON.stringify({ driftFindings }) }] };
    }
  );

  server.registerTool(
    'apply_safe_remediation',
    {
      description:
        `State-changing. Applies exactly one of the three safelisted fixes -- ${SAFE_ACTIONS.join(', ')} -- and nothing else; any other action name is refused. Requires confirmed: true, set only after the user has explicitly agreed to this exact action. Never use this for a code-bug or config-drift root cause -- those must go through open_fix_pr instead, every time.`,
      inputSchema: { action: z.enum(['retry', 'dependency-pin', 'cache-clear']), confirmed: z.boolean() },
    },
    async ({ action, confirmed }) => {
      if (confirmed !== true) {
        throw new Error('apply_safe_remediation requires confirmed: true');
      }
      const branch = currentBranch();

      if (action === 'dependency-pin') {
        const configPath = path.join(REPO_ROOT, 'app', 'stay-formatter.config.json');
        fs.writeFileSync(configPath, JSON.stringify({ version: 'good' }, null, 2) + '\n');
        git(['add', 'app/stay-formatter.config.json']);
        git(['commit', '-m', 'fix: pin stay-formatter to known-good version']);
        git(['push', 'origin', branch]);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                action,
                result: 'Pinned stay-formatter back to the known-good version, committed and pushed -- a new run will trigger automatically.',
              }),
            },
          ],
        };
      }

      // retry and cache-clear (this lab's app has no real cache to clear,
      // so cache-clear is modelled identically to retry) both re-run the
      // failed jobs on the latest run for the current branch.
      const runs = JSON.parse(gh(['run', 'list', '--branch', branch, '--limit', '1', '--json', 'databaseId']));
      if (runs.length === 0) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'No run to retry.' }) }] };
      }
      gh(['run', 'rerun', String(runs[0].databaseId), '--failed']);
      return {
        content: [{ type: 'text', text: JSON.stringify({ action, result: `Re-ran the failed jobs for run ${runs[0].databaseId}.` }) }],
      };
    }
  );

  server.registerTool(
    'open_fix_pr',
    {
      description:
        'State-changing. Opens a draft pull request for a root cause that is NOT safe to auto-apply (code bug, config drift): a new branch, an explanation of the root cause and the proposed fix, and an explicit human-approval requirement in the PR body. Requires confirmed: true. Never merges, and never pushes directly to the branch others build on.',
      inputSchema: { branchName: z.string(), title: z.string(), body: z.string(), confirmed: z.boolean() },
    },
    async ({ branchName, title, body, confirmed }) => {
      if (confirmed !== true) {
        throw new Error('open_fix_pr requires confirmed: true');
      }
      git(['checkout', '-b', branchName]);
      git(['commit', '--allow-empty', '-m', title]);
      git(['push', '-u', 'origin', branchName]);
      const prUrl = gh([
        'pr',
        'create',
        '--draft',
        '--title',
        title,
        '--body',
        `${body}\n\n**Requires human approval before merge -- not auto-applied by the agent.**`,
      ]).trim();
      return { content: [{ type: 'text', text: JSON.stringify({ prUrl, status: 'draft-opened', requiresHumanApproval: true }) }] };
    }
  );

  return server;
}

// Stateless Streamable HTTP -- same simplification as the Backend lab's MCP
// server: a fresh transport (and server) per request, fine for a training
// lab with one client.
function createMcpTransport() {
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  buildServer().connect(transport);
  return transport;
}

module.exports = { createMcpTransport, buildServer };
