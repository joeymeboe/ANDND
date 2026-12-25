'use strict';
module.exports = {
  bind: require('./bridge.cjs').bind,
  compile: require('./core.cjs').compile,
  simulate: require('./simulate.cjs').simulate
};
