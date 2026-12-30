#!/usr/bin/env node
// Switches the active failure scenario -- the same "mode switch" convention
// used by the QE and Backend labs' npm run start:<mode> scripts, except a
// scenario here changes which fixtures (and, for config-drift, the cluster
// state) are in play, rather than which server starts. Usage:
//
//   node scripts/set-scenario.js <baseline|code-bug|dependency|flaky-test|infra|config-drift>
//
// Only one scenario is ever active at a time. The four app-level scenarios
// (code-bug/dependency/flaky-test/infra) toggle instantly via committed
// fixture files alone, exactly as in v1 -- no cluster involved. Only
// config-drift (and resyncing back out of it) touches "the cluster's live
// state" -- see live-state/source.json / scripts/set-cluster-source.js for
// which of the two sources (your real Codespace cluster, or the file
// fallback) that means right now.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const VALID = ['baseline', 'code-bug', 'dependency', 'flaky-test', 'infra', 'config-drift'];

const name = process.argv[2];

if (!VALID.includes(name)) {
  console.error(`Usage: node scripts/set-scenario.js <${VALID.join('|')}>`);
  process.exit(1);
}

const definition = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'scenarios', 'definitions', `${name}.json`), 'utf8')
);

// 1. Record the active scenario -- app/src/digest.js and app/test/*.test.js
//    read this file at require-time.
fs.writeFileSync(path.join(ROOT, 'scenarios', 'active.json'), JSON.stringify({ name }, null, 2) + '\n');

// 2. Reset the flaky-test counter so the pattern is reproducible from a
//    clean start every time you switch into (or out of) that scenario.
const counterPath = path.join(ROOT, 'scenarios', '.flaky-counter');
try {
  fs.unlinkSync(counterPath);
} catch (e) {
  // Nothing to remove on a fresh clone -- fine.
}

// 3. Point the local "dependency" at its good or bad version.
fs.writeFileSync(
  path.join(ROOT, 'app', 'stay-formatter.config.json'),
  JSON.stringify({ version: name === 'dependency' ? 'bad' : 'good' }, null, 2) + '\n'
);

// 4. Sync "the cluster's live state." Only config-drift ever drifts it on
//    purpose; every other scenario -- baseline included -- resyncs back to
//    the declared manifest, so leaving config-drift always leaves things
//    clean again. What "sync" actually means depends on live-state/source.json:
function readSourceConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'live-state', 'source.json'), 'utf8'));
  } catch (e) {
    return { source: 'codespace', bridgeUrl: 'http://localhost:7070' };
  }
}

function swapSnapshot(variant) {
  fs.copyFileSync(
    path.join(ROOT, 'live-state', `snapshot.${variant}.json`),
    path.join(ROOT, 'live-state', 'snapshot.json')
  );
}

const { source } = readSourceConfig();

if (source === 'file') {
  // Fallback mode: no cluster involved at all -- just swap which committed
  // fixture live-cluster-state.js reads.
  if (name === 'config-drift') {
    swapSnapshot('drifted');
    console.log('(file fallback) live-state/snapshot.json swapped to the drifted fixture.');
  } else {
    swapSnapshot('matching');
    console.log('(file fallback) live-state/snapshot.json swapped back to the matching fixture.');
  }
} else {
  // Codespace mode: this machine has no minikube binary -- it only exists
  // inside your Codespace. Print the exact commands rather than running
  // anything remotely; nothing in this lab changes cluster state silently
  // or over the network.
  if (name === 'config-drift') {
    console.log('config-drift needs your real cluster drifted. In your Codespace terminal, run:');
    console.log('  minikube kubectl -- scale deployment/stay-digest-service -n breezewood --replicas=5');
    console.log('  minikube kubectl -- set env deployment/stay-digest-service -n breezewood DIGEST_FEATURE_FLAG_INCLUDE_RATES=true');
  } else {
    console.log('Leaving config-drift (or already out of it). In your Codespace terminal, run:');
    console.log('  minikube kubectl -- apply -f iac/k8s/stay-digest-deployment.yaml -n breezewood');
    console.log('(Skip this if your cluster is already in sync, or isn\'t running yet -- only config-drift strictly needs it.)');
  }
}

console.log(`Scenario set to "${name}".`);
console.log(definition.summary);
if (definition.failingStep) {
  console.log(`Expect this to fail at the CI step: "${definition.failingStep}".`);
}
