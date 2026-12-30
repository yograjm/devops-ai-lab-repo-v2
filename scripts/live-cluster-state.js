#!/usr/bin/env node
// Reads "the cluster's live state" from whichever source
// live-state/source.json currently points at -- one shared implementation,
// so scripts/check-iac-drift.js and pipeline-insights' get_live_cluster_state
// / diff_iac_drift tools never each reimplement this.
//
// This script itself never talks to minikube directly. The real minikube
// cluster only exists inside your Codespace (Section 1); this repo's own
// local machine has no minikube binary at all. Two sources:
//
//   "codespace" (default) -- fetches live-state/source.json's bridgeUrl
//   (normally http://localhost:7070, reached via `gh codespace ports
//   forward 7070:7070` to cluster-bridge.js running inside the Codespace,
//   which is the one thing that actually runs `minikube kubectl --`).
//
//   "file" -- the fallback: reads the committed live-state/snapshot.json
//   fixture instead, for when the Codespace/minikube isn't cooperating.
//
// Switch between them with scripts/set-cluster-source.js.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_PATH = path.join(ROOT, 'live-state', 'source.json');
const SNAPSHOT_PATH = path.join(ROOT, 'live-state', 'snapshot.json');

function readSourceConfig() {
  try {
    return JSON.parse(fs.readFileSync(SOURCE_PATH, 'utf8'));
  } catch (e) {
    return { source: 'codespace', bridgeUrl: 'http://localhost:7070' };
  }
}

async function getLiveClusterState() {
  const config = readSourceConfig();

  if (config.source === 'file') {
    return JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
  }

  const bridgeUrl = config.bridgeUrl || 'http://localhost:7070';
  let response;
  try {
    response = await fetch(`${bridgeUrl}/live-cluster-state`);
  } catch (e) {
    throw new Error(
      `Could not reach the cluster bridge at ${bridgeUrl} (${e.message}). Checklist: is cluster-bridge.js ` +
      `running inside your Codespace, and is \`gh codespace ports forward\` still active? ` +
      `If you can't fix this right now, switch to the fallback: node scripts/set-cluster-source.js file`
    );
  }
  if (!response.ok) {
    throw new Error(`Cluster bridge at ${bridgeUrl} returned ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

module.exports = { getLiveClusterState };

if (require.main === module) {
  getLiveClusterState()
    .then((state) => console.log(JSON.stringify(state, null, 2)))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
