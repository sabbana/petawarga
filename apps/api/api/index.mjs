// Native ESM entrypoint for Vercel Serverless (avoids CJS require(esm) block on NestJS 12 — D35).
import handler from '../dist-esm/serverless.js';

export default handler;
