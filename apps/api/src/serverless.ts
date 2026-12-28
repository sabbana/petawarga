import 'reflect-metadata';
import { createServerlessHandler, type ExpressRequestHandler } from './app-factory';

let cachedHandlerPromise: Promise<ExpressRequestHandler> | null = null;

function getHandler(): Promise<ExpressRequestHandler> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = createServerlessHandler().catch((err) => {
      cachedHandlerPromise = null;
      throw err;
    });
  }
  return cachedHandlerPromise;
}

/**
 * Compiled CommonJS Vercel Serverless handler (preserves NestJS emitDecoratorMetadata — D35).
 */
export default async function handler(req: unknown, res: unknown): Promise<void> {
  const appHandler = await getHandler();
  appHandler(req, res);
}
