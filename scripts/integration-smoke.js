#!/usr/bin/env node
// Simulates a separate "integration smoke check" CI step, distinct from the
// unit test step -- an external-dependency timeout that has nothing to do
// with the app's own code, exercising the "infra" root-cause category.
const http = require('http');
const path = require('path');

const activeScenario = require(path.join(__dirname, '..', 'scenarios', 'active.json')).name;

if (activeScenario !== 'infra') {
  console.log('Integration smoke check: no external dependency configured for this scenario, skipping.');
  process.exit(0);
}

console.log('Integration smoke check: contacting the property-rates lookup service at http://127.0.0.1:59999 ...');

const req = http.get({ host: '127.0.0.1', port: 59999, path: '/ping', timeout: 2000 }, () => {
  console.log('Integration smoke check: OK');
  process.exit(0);
});

req.on('error', (err) => {
  console.error(`Integration smoke check FAILED: could not reach property-rates lookup service -- ${err.code}: ${err.message}`);
  process.exit(1);
});

req.on('timeout', () => {
  req.destroy();
  console.error('Integration smoke check FAILED: property-rates lookup service timed out after 2000ms');
  process.exit(1);
});
