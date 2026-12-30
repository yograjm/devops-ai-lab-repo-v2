#!/usr/bin/env node
// Compares the declared Kubernetes manifest against "the cluster's live
// state" (via scripts/live-cluster-state.js, which reads either the real
// cluster bridge or the file-based fallback -- see that file). Exported as
// a module so pipeline-insights' diff_iac_drift MCP tool can reuse the
// exact same logic -- one source of truth, not two implementations that
// could drift from each other.
//
// Not wired into .github/workflows/ci.yml -- a GitHub Actions runner can
// never reach a cluster that only exists inside your Codespace (see the
// "From lab to production" section for why that's not just a lab
// limitation). Run it by hand, or let the agent's diff_iac_drift tool call
// it, any time your cluster source is reachable.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getLiveClusterState } = require('./live-cluster-state');

const ROOT = path.resolve(__dirname, '..');

function getDeclared() {
  const doc = yaml.load(
    fs.readFileSync(path.join(ROOT, 'iac', 'k8s', 'stay-digest-deployment.yaml'), 'utf8')
  );
  const container = doc.spec.template.spec.containers[0];
  const flagEnv = (container.env || []).find((e) => e.name === 'DIGEST_FEATURE_FLAG_INCLUDE_RATES') || {};
  return {
    replicas: doc.spec.replicas,
    cpuLimit: container.resources.limits.cpu,
    memoryLimit: container.resources.limits.memory,
    includeRatesFlag: flagEnv.value,
  };
}

async function getLive() {
  const live = await getLiveClusterState();
  return {
    replicas: live.replicasDesired,
    cpuLimit: live.resources.cpuLimit,
    memoryLimit: live.resources.memoryLimit,
    includeRatesFlag: live.env.DIGEST_FEATURE_FLAG_INCLUDE_RATES,
  };
}

async function computeDrift() {
  const declared = getDeclared();
  const live = await getLive();
  const findings = [];
  for (const field of Object.keys(declared)) {
    if (String(declared[field]) !== String(live[field])) {
      findings.push({ field, declared: declared[field], live: live[field] });
    }
  }
  return findings;
}

module.exports = { computeDrift, getDeclared, getLive };

if (require.main === module) {
  (async () => {
    let findings;
    try {
      findings = await computeDrift();
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
    if (findings.length === 0) {
      console.log('IaC drift gate: no drift detected -- declared config matches the live cluster.');
      process.exit(0);
    }
    console.error(`IaC drift gate FAILED: ${findings.length} field(s) have drifted from the declared manifest:`);
    for (const finding of findings) {
      console.error(`  - ${finding.field}: declared=${finding.declared}, live=${finding.live}`);
    }
    process.exit(1);
  })();
}
