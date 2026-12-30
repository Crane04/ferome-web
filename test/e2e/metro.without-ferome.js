// The example's Metro config with withFerome removed.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(path.join(__dirname, '../../example'));
