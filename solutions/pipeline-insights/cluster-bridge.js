// REFERENCE IMPLEMENTATION ONLY -- Section 2.
//
// Runs INSIDE your Codespace, not on your own machine -- it's the one thing
// in this lab that actually calls `minikube kubectl --`, because minikube
// only exists there. Build this file with Cursor on your own machine like
// everything else in pipeline-insights/, then drag it (just this one file)
// into your Codespace's Explorer and start it there:
//
//   node cluster-bridge.js
//
// No npm install needed -- only Node's own built-ins (http, child_process).
// Reach it from your own machine with:
//
//   gh codespace ports forward 7070:7070
//
// which tunnels localhost:7070 on your machine to port 7070 inside the
// Codespace, authenticated via your already-logged-in `gh` session -- no
// public URL, no manual "port visibility" toggling. The local
// pipeline-insights server's get_live_cluster_state/diff_iac_drift tools
// then reach it at http://localhost:7070/live-cluster-state (the default
// in live-state/source.json).
//
// Deliberately read-only: this is the only thing with network access to
// the cluster, so it exposes exactly one GET endpoint and nothing that
// changes state. Scenario setup that does need to drift the cluster
// (config-drift) is a command you run yourself in this same Codespace
// terminal -- see scripts/set-scenario.js's printed instructions.
const http = require('http');
const { execFileSync } = require('child_process');

const PORT = Number(process.env.PORT) || 7070;
const NAMESPACE = 'breezewood';
const DEPLOYMENT = 'stay-digest-service';

function minikubeKubectl(args) {
  return execFileSync('minikube', ['kubectl', '--', ...args], { encoding: 'utf8' });
}

function assertClusterRunning() {
  try {
    execFileSync('minikube', ['status'], { encoding: 'utf8' });
  } catch (e) {
    throw new Error('minikube is not running in this Codespace. Start it first (Section 1): minikube start --driver=docker');
  }
}

function getLiveClusterState() {
  assertClusterRunning();

  const deployment = JSON.parse(
    minikubeKubectl(['get', 'deployment', DEPLOYMENT, '-n', NAMESPACE, '-o', 'json'])
  );
  const podList = JSON.parse(
    minikubeKubectl(['get', 'pods', '-n', NAMESPACE, '-l', `app=${DEPLOYMENT}`, '-o', 'json'])
  );

  const container = deployment.spec.template.spec.containers[0];
  const flagEnv = (container.env || []).find((e) => e.name === 'DIGEST_FEATURE_FLAG_INCLUDE_RATES') || {};

  return {
    deployment: DEPLOYMENT,
    namespace: NAMESPACE,
    replicasDesired: deployment.spec.replicas,
    replicasAvailable: deployment.status.availableReplicas || 0,
    resources: {
      cpuLimit: container.resources.limits.cpu,
      memoryLimit: container.resources.limits.memory,
    },
    env: { DIGEST_FEATURE_FLAG_INCLUDE_RATES: flagEnv.value },
    pods: podList.items.map((pod) => ({
      name: pod.metadata.name,
      phase: pod.status.phase,
      ready: (pod.status.containerStatuses || []).every((c) => c.ready),
    })),
    observedAt: new Date().toISOString(),
  };
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/live-cluster-state') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Only GET /live-cluster-state is served here.' }));
    return;
  }
  try {
    const state = getLiveClusterState();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(state));
  } catch (e) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
});

server.listen(PORT, () => {
  console.log(`cluster-bridge listening on :${PORT} -- GET /live-cluster-state`);
});
