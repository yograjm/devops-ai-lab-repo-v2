# devops-ai-lab-repo-v2

Starter repository for the **AI-Driven DevOps Hands-On Lab** — see
`AI-Driven_DevOps_Hands-On_Lab_v2.html` in the parent folder.

## Two separate environments

This lab deliberately keeps two environments apart:

- **Your own machine** — Cursor, a local clone of your fork, and everything
  you build with it: the full `pipeline-insights` MCP server (all seven
  tools) and the Python triage agent. Cursor has no built-in GitHub
  Codespaces integration, so it never connects to the Codespace below —
  there's no Remote-SSH setup in this version.
- **Your GitHub Codespace** — opened separately, in its own browser tab.
  The only things that run there are the real minikube cluster, and one
  small file you drag in: `cluster-bridge.js`, the only thing in this lab
  that actually calls `minikube kubectl --`.

Whenever a step needs a file inside the Codespace, you **drag and drop** it
from your local Cursor workspace into the Codespace's own Explorer pane —
there's no git sync between the two. Treat the Codespace as an isolated
execution sandbox you populate on purpose, not a mirror that's kept
up to date automatically.

Your local machine reaches `cluster-bridge.js` with
`gh codespace ports forward 7070:7070` — a private, authenticated tunnel,
not a public URL.

## What's running, and where

| Piece | Stack | Runs on | Role |
|---|---|---|---|
| `app/` (`stay-digest-service`) | Node.js + Express | Both (locally for quick checks; built into the cluster in Section 1) | A deliberately thin app — a nightly guest-stay digest for Breezewood Hotels. The pipeline and the infra around it are the point, not this app's logic. |
| `.github/workflows/ci.yml` | GitHub Actions | GitHub | Install, unit tests, an integration smoke check, a simulated deploy — no IaC drift gate (see below). |
| `iac/k8s/` | Kubernetes manifest | — | Declared infra — applied for real to a minikube cluster in Section 1 (dragged into the Codespace first). |
| A real minikube cluster | Kubernetes (Docker driver) | **Codespace only** | Started inside your Codespace in Section 1. |
| `cluster-bridge.js` | Node.js (no deps) | **Codespace only** | Built via Cursor (Section 2) on your machine, then dragged in. The only thing that calls `minikube kubectl --`; exposes one read-only `GET /live-cluster-state` endpoint. |
| `pipeline-insights/` | Node.js MCP server | **Your machine only** | Built in **Section 2**. Gives the triage agent its seven tools; the two cluster-reading ones reach `cluster-bridge.js` over a forwarded port, or the file-based fallback. |
| `triage-agent/` | Python + LangChain + xAI Grok | **Your machine only** | Built in **Section 3**. The CI/CD Failure Triage Agent. |

## Why there's no IaC drift gate in CI

v1 had one (`npm run drift-check` as a CI step). The "live state" here is
either a real cluster that only exists inside your running Codespace, or a
local fixture — a GitHub-hosted Actions runner can reach neither. The drift
check is interactive only: run `npm run drift-check` yourself, or let the
triage agent's `diff_iac_drift` tool call it. The Lab Guide's "From lab to
production" section explains why this is a real production consideration
(ephemeral CI runners vs. a long-lived environment with cluster
credentials), not just a lab shortcut.

## Fallback: no working Codespace? Use the file-based cluster state

If your Codespace or minikube isn't cooperating, switch
`get_live_cluster_state`/`diff_iac_drift` over to a committed JSON fixture
instead of the real cluster:

```bash
node scripts/set-cluster-source.js file       # fallback -- no Codespace needed
node scripts/set-cluster-source.js codespace  # back to the real cluster (default)
```

`scripts/set-scenario.js` already knows about both modes — in file mode,
`config-drift` swaps `live-state/snapshot.json` to the drifted fixture for
you; in codespace mode it prints the two `minikube kubectl` commands to run
yourself inside the Codespace terminal.

## The five failure scenarios

Only one scenario is active at a time. Switch with:

```bash
node scripts/set-scenario.js <baseline|code-bug|dependency|flaky-test|infra|config-drift>
```

| Scenario | Root-cause category | Fails at | Touches the cluster? |
|---|---|---|---|
| `baseline` | — | nothing; everything passes | Resyncs the cluster to the declared manifest (prints the command, or swaps the file fixture) |
| `code-bug` | Code | Run unit tests | No |
| `dependency` | Dependency | Run unit tests | No |
| `flaky-test` | Flaky test | Run unit tests (fails on odd-numbered runs only) | No |
| `infra` | Infra | Integration smoke check | No |
| `config-drift` | Config drift | IaC drift gate (interactive) | **Yes** — real cluster: scales to 5 replicas + flips the feature-flag env var (commands printed for you to run in the Codespace); file fallback: swaps in the drifted fixture |

`remediations/known_fixes.json` is the ground truth for which failures are
safe to self-heal and which must always be escalated to a human — see the
Lab Guide's Section 4.

## Run it locally (your own machine)

```bash
npm ci                       # repo-root scripts (js-yaml for the drift check)
cd app && npm ci && cd ..    # the app itself

node scripts/set-scenario.js baseline
cd app && npm start          # http://localhost:5000/health, /digest
```

In a second terminal, with the app still running:

```bash
cd app && npm test                  # unit tests
npm run smoke                       # integration smoke check
npm run drift-check                 # against whichever cluster source is active
```

## Starting the real cluster (Section 1 of the Lab Guide has the full sequence)

Inside your **Codespace's own terminal** (not your local one):

```bash
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube_latest_amd64.deb
sudo dpkg -i minikube_latest_amd64.deb
minikube start --driver=docker
minikube status

# After dragging app/, iac/ and scenarios/ into the Codespace:
eval $(minikube docker-env)
docker build -f app/Dockerfile -t stay-digest-service:lab .
minikube kubectl -- create namespace breezewood
minikube kubectl -- apply -f iac/k8s/stay-digest-deployment.yaml -n breezewood
minikube kubectl -- rollout status deployment/stay-digest-service -n breezewood
```

Then, after dragging `cluster-bridge.js` in too:

```bash
node cluster-bridge.js        # inside the Codespace
```

And on your own machine, in a dedicated terminal left running:

```bash
gh codespace ports forward 7070:7070
```

## Repository layout

```
devops-ai-lab-repo-v2/
├── .devcontainer/devcontainer.json  # Node 20 + Docker (from the Codespaces base image) -- no SSH, no Python
├── app/                        # stay-digest-service (Node/Express)
│   ├── Dockerfile              # built inside minikube's own docker-env -- no registry
│   ├── src/                    # digest.js reads scenarios/active.json + stay-formatter.config.json
│   ├── vendor/                 # the local "dependency", good + bad versions
│   └── test/                   # digest, dependency and flaky-test cases
├── .github/workflows/ci.yml    # the real pipeline (no drift gate -- see above)
├── scenarios/                  # active.json + one definition per scenario
├── scripts/
│   ├── set-scenario.js         # fixture switch for 4 scenarios + cluster drift/resync for config-drift
│   ├── set-cluster-source.js   # toggles live-state/source.json between "codespace" and "file"
│   ├── live-cluster-state.js   # one shared reader -- fetches cluster-bridge.js, or reads the file fallback
│   ├── check-iac-drift.js      # declared-vs-live diff, reused by the MCP tool
│   └── integration-smoke.js
├── live-state/
│   ├── source.json             # which source is active -- codespace (default) or file
│   └── snapshot*.json          # file-fallback fixtures (matching / drifted / current)
├── remediations/known_fixes.json  # safe-fix lookup table -- also the agent's remediation source
├── iac/k8s/                    # declared infra -- applied for real to the Codespace's cluster
├── pipeline-insights/           # empty to start -- MCP server (Section 2), runs on your machine
├── triage-agent/                # empty to start -- Python/LangChain/Grok agent (Section 3), runs on your machine
├── solutions/                  # reference rule/MCP/bridge/agent/Skill files -- self-check only, see solutions/README.md
└── .cursor/
    └── mcp.json                # empty to start -- register pipeline-insights here in Section 2
```
