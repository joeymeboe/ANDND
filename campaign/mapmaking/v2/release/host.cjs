'use strict';
const {lookup}=require('./catalog.cjs');
const {open}=require('../runtime/index.cjs');
module.exports={open:dm=>open(dm,lookup())};
