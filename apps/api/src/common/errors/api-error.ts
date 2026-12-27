import { HttpException, HttpStatus } from '@nestjs/common';
import type { LocalizedMessage } from '@petawarga/contracts';

export class ApiHttpException extends HttpException {
  constructor(
    status: HttpStatus,
    public override readonly errorCode: string,
    public readonly localizedMessage: LocalizedMessage,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(
      {
        errorCode,
        localizedMessage,
        fieldErrors,
      },
      status,
    );
  }
}
