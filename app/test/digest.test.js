const { nightsBetween } = require('../src/digest');

test('nightsBetween returns the correct number of nights for a 2-night stay', () => {
  expect(nightsBetween('2026-12-10', '2026-12-12')).toBe(2);
});

test('nightsBetween returns the correct number of nights for a 1-night stay', () => {
  expect(nightsBetween('2026-12-14', '2026-12-15')).toBe(1);
});
