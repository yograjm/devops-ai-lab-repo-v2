const { formatStayLine } = require('../src/digest');

test('formatStayLine formats a stay line without throwing', () => {
  expect(() =>
    formatStayLine({ guestName: 'Asha Rao', checkIn: '2026-12-10', checkOut: '2026-12-12' })
  ).not.toThrow();
});
