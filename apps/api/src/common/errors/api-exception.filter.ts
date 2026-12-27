import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { LocalizedMessage } from '@petawarga/contracts';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { ApiHttpException } from './api-error';
import { buildErrorEnvelope } from './response-envelope';

interface RequestWithTrace extends Request {
  traceId?: string;
}

const DEFAULT_MESSAGES: Record<number, LocalizedMessage> = {
  400: { id: 'Permintaan tidak valid', en: 'Bad request' },
  401: { id: 'Autentikasi diperlukan', en: 'Unauthorized' },
  403: { id: 'Akses ditolak', en: 'Forbidden' },
  404: { id: 'Data tidak ditemukan', en: 'Not found' },
  409: { id: 'Konflik versi atau data', en: 'Conflict' },
  422: { id: 'Data tidak valid', en: 'Unprocessable entity' },
  429: { id: 'Terlalu banyak permintaan', en: 'Too many requests' },
  500: { id: 'Terjadi kesalahan sistem', en: 'Internal server error' },
};

function statusToDefaultCode(status: number): string {
  switch (status) {
    case 400:
      return 'PW-BAD-REQUEST';
    case 401:
      return 'PW-UNAUTHORIZED';
    case 403:
      return 'PW-FORBIDDEN';
    case 404:
      return 'PW-NOT-FOUND';
    case 409:
      return 'PW-CONFLICT';
    case 422:
      return 'PW-VALIDATION-ERROR';
    case 429:
      return 'PW-RATE-LIMITED';
    default:
      return 'PW-INTERNAL-ERROR';
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithTrace>();
    const traceId = request.traceId ?? randomUUID();

    if (exception instanceof ApiHttpException) {
      const status = exception.getStatus();
      const body = buildErrorEnvelope(
        traceId,
        `PW-ERR-${status}`,
        exception.localizedMessage,
        exception.errorCode,
        exception.fieldErrors,
      );
      response.status(status).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const message = DEFAULT_MESSAGES[status] ?? {
        id: 'Permintaan tidak dapat diproses',
        en: 'Request could not be processed',
      };

      let fieldErrors: Record<string, string[]> | undefined;
      if (typeof rawResponse === 'object' && rawResponse !== null && 'message' in rawResponse) {
        const msg = (rawResponse as { message: unknown }).message;
        if (Array.isArray(msg)) {
          fieldErrors = {
            request: msg.map((entry) => String(entry)),
          };
        }
      }

      const body = buildErrorEnvelope(
        traceId,
        `PW-ERR-${status}`,
        message,
        statusToDefaultCode(status),
        fieldErrors,
      );
      response.status(status).json(body);
      return;
    }

    // Never expose internal exception messages, SQL errors, or stack traces.
    const status = HttpStatus.INTERNAL_SERVER_ERROR;
    const body = buildErrorEnvelope(
      traceId,
      'PW-ERR-500',
      DEFAULT_MESSAGES[500] ?? { id: 'Kesalahan sistem', en: 'Internal server error' },
      'PW-INTERNAL-ERROR',
    );
    response.status(status).json(body);
  }
}
