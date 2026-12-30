const express = require('express');
const { buildDigest } = require('./digest');
const seededStays = require('./seededStays');

const app = express();

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'stay-digest-service' });
});

app.get('/digest', (req, res) => {
  res.json({ digest: buildDigest(seededStays) });
});

module.exports = app;
