// Simulated local dependency, version 1.0.0 -- the "known-good" version.
// Accepts plain ISO date strings, exactly what app/src/digest.js passes.
function formatStayLine({ guestName, checkIn, checkOut }) {
  return `${guestName}: ${checkIn} -> ${checkOut}`;
}

module.exports = { formatStayLine, version: '1.0.0' };
