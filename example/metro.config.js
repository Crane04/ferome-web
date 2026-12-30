const { getDefaultConfig } = require('expo/metro-config');
const { withFerome } = require('@ferome/web/metro');

module.exports = withFerome(getDefaultConfig(__dirname));
