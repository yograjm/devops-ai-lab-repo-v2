// Reproducible, not truly random: fails on odd-numbered runs, passes on
// even-numbered runs, only while the "flaky-test" scenario is active --
// under any other scenario this test is a trivial pass, so it never
// contaminates another scenario's result.
const fs = require('fs');
const path = require('path');

const activeScenario = require('../../scenarios/active.json').name;
const counterPath = path.join(__dirname, '..', '..', 'scenarios', '.flaky-counter');

test('digest generation completes within the expected window', () => {
  if (activeScenario !== 'flaky-test') {
    expect(true).toBe(true);
    return;
  }

  let n = 0;
  try {
    n = parseInt(fs.readFileSync(counterPath, 'utf8'), 10) || 0;
  } catch (e) {
    n = 0;
  }
  n += 1;
  fs.writeFileSync(counterPath, String(n));

  expect(n % 2).toBe(0);
});
