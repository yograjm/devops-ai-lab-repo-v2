// Breezewood Hotels nightly guest-stay digest -- deliberately thin business
// logic. The pipeline and the infra around it are what this lab is about,
// not this file. Two lines below read scenarios/active.json and
// stay-formatter.config.json on purpose -- see scenarios/README.md.
const activeScenario = require('../../scenarios/active.json').name;
const formatterConfig = require('../stay-formatter.config.json');

const formatter =
  formatterConfig.version === 'bad'
    ? require('../vendor/stay-formatter-bad')
    : require('../vendor/stay-formatter-good');

function nightsBetween(checkIn, checkOut) {
  const ms = new Date(checkOut) - new Date(checkIn);
  const nights = Math.round(ms / 86400000);
  // Seeded bug for the "code-bug" scenario -- an off-by-one. The fix is a
  // one-line revert of this branch; see remediations/known_fixes.json.
  return activeScenario === 'code-bug' ? nights - 1 : nights;
}

function formatStayLine(stay) {
  return formatter.formatStayLine(stay);
}

function buildDigest(stays) {
  return stays.map((stay) => ({
    ...stay,
    nights: nightsBetween(stay.checkIn, stay.checkOut),
    line: formatStayLine(stay),
  }));
}

module.exports = { nightsBetween, formatStayLine, buildDigest };
