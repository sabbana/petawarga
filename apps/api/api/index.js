'use strict';

// Delegates to tsc-compiled CommonJS bundle so NestJS decorator metadata stays intact on Vercel (D35).
const handler = require('../dist/serverless').default;
module.exports = handler;
