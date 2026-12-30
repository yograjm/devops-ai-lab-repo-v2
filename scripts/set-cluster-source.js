#!/usr/bin/env node
// Switches where get_live_cluster_state/diff_iac_drift read "the cluster's
// live state" from. Two sources, never both:
//
//   node scripts/set-cluster-source.js codespace [bridgeUrl]   (default)
//   node scripts/set-cluster-source.js file
//
// "codespace" fetches live-state/source.json's bridgeUrl -- normally
// http://localhost:7070, reached via `gh codespace ports forward 7070:7070`
// to the cluster-bridge.js you ran inside your Codespace (Section 2). This
// is the real path: a real minikube cluster, a real Deployment, real Pods.
//
// "file" is the fallback for when the Codespace or minikube itself isn't
// cooperating -- it switches live-cluster-state.js over to reading a
// committed JSON fixture (live-state/snapshot.json) instead, the same
// mechanic v1 of this lab used throughout. You can still work through every
// section and see both drift and no-drift outcomes; you just won't be
// reading a real cluster while doing it.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_PATH = path.join(ROOT, 'live-state', 'source.json');

const mode = process.argv[2];
const bridgeUrlArg = process.argv[3];

if (!['codespace', 'file'].includes(mode)) {
  console.error('Usage: node scripts/set-cluster-source.js <codespace|file> [bridgeUrl]');
  process.exit(1);
}

if (mode === 'file') {
  fs.writeFileSync(SOURCE_PATH, JSON.stringify({ source: 'file' }, null, 2) + '\n');
  console.log('Cluster source set to "file" -- reading live-state/snapshot.json instead of a real cluster.');
  console.log('Use node scripts/set-scenario.js <name> as usual; config-drift will swap the fixture for you.');
} else {
  const bridgeUrl = bridgeUrlArg || 'http://localhost:7070';
  fs.writeFileSync(SOURCE_PATH, JSON.stringify({ source: 'codespace', bridgeUrl }, null, 2) + '\n');
  console.log(`Cluster source set to "codespace" -- fetching ${bridgeUrl}/live-cluster-state.`);
  console.log('Make sure cluster-bridge.js is running inside your Codespace and `gh codespace ports forward` is active.');
}
