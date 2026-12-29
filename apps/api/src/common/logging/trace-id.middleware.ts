import { Injectable, type NestMiddleware } from '@nestjs/common';
import { TRACE_ID_HEADER_NAME } from '@petawarga/contracts';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { isUuid } from '../validation/uuid';

export interface RequestWithContext extends Request {
  traceId?: string;
}

/**
 * Attaches a validated UUID trace_id and logs request outcome without PII,
 * bodies, query strings, cookies, or authorization tokens (BR-16).
 */
@Injectable()
export class TraceIdMiddleware implements NestMiddleware {
  use(req: RequestWithContext, res: Response, next: NextFunction): void {
    const inbound = req.header(TRACE_ID_HEADER_NAME);
    const traceId = inbound && isUuid(inbound) ? inbound : randomUUID();
    req.traceId = traceId;
    res.setHeader(TRACE_ID_HEADER_NAME, traceId);

    const startedAt = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test') {
        return;
      }
      const rawPath =
        typeof req.route === 'object' && req.route !== null && 'path' in req.route
          ? String((req.route as { path: unknown }).path)
          : req.path;
      const routePath = rawPath
        .replace(/(\/public\/shares\/)[^/]+/, '$1:token')
        .replace(/(\/public\/incidents\/)[^/]+/, '$1:token');
      const entry = {
        trace_id: traceId,
        service: 'petawarga-api',
        action: `${req.method} ${routePath}`,
        status_code: res.statusCode,
        outcome: res.statusCode < 400 ? 'ok' : 'error',
        duration_ms: Date.now() - startedAt,
      };
      process.stdout.write(`${JSON.stringify(entry)}\n`);
    });

    next();
  }
}
