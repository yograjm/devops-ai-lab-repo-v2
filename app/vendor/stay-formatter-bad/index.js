// Simulated local dependency, version 2.0.0 -- a breaking change: it now
// requires a real Date object for checkIn/checkOut instead of a plain ISO
// string, and throws otherwise. app/src/digest.js still passes plain
// strings (it was never updated for the breaking change), so this throws.
function formatStayLine({ guestName, checkIn, checkOut }) {
  return `${guestName}: ${checkIn.toISOString()} -> ${checkOut.toISOString()}`;
}

module.exports = { formatStayLine, version: '2.0.0' };
