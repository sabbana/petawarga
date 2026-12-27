import { HttpStatus } from '@nestjs/common';
import { ApiHttpException } from '../errors/api-error';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function assertUuid(value: string, code: string): void {
  if (!isUuid(value)) {
    throw new ApiHttpException(HttpStatus.BAD_REQUEST, code, {
      id: 'Format ID tidak valid',
      en: 'Invalid ID format',
    });
  }
}

export function parseQuotedIfMatch(header: string | undefined): number | null {
  if (!header) {
    return null;
  }
  const match = /^"([1-9][0-9]*)"$/.exec(header.trim());
  if (!match || !match[1]) {
    return null;
  }
  const parsed = Number(match[1]);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

export function assertIfMatch(ifMatch: string | undefined): number {
  const version = parseQuotedIfMatch(ifMatch);
  if (version === null) {
    throw new ApiHttpException(HttpStatus.BAD_REQUEST, 'PW-IF-MATCH-REQUIRED', {
      id: 'Header If-Match integer bertanda kutip wajib dikirim',
      en: 'Quoted integer If-Match header is required',
    });
  }
  return version;
}
