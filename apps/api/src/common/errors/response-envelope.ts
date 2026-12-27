import type {
  ApiEnvelope,
  ApiErrorDetail,
  ApiListEnvelope,
  ApiPagination,
  LocalizedMessage,
} from '@petawarga/contracts';

export function buildDetailEnvelope<T>(
  traceId: string,
  responseCode: string,
  message: LocalizedMessage,
  detail: T,
): ApiEnvelope<T> {
  return {
    trace_id: traceId,
    response_schema: {
      response_code: responseCode,
      response_message: message,
    },
    response_output: {
      detail,
    },
  };
}

export function buildListEnvelope<T>(
  traceId: string,
  responseCode: string,
  message: LocalizedMessage,
  content: T[],
  pagination: ApiPagination,
): ApiListEnvelope<T> {
  return {
    trace_id: traceId,
    response_schema: {
      response_code: responseCode,
      response_message: message,
    },
    response_output: {
      list: {
        content,
        pagination,
      },
    },
  };
}

export function buildErrorEnvelope(
  traceId: string,
  responseCode: string,
  message: LocalizedMessage,
  errorCode: string,
  fieldErrors?: Record<string, string[]>,
): ApiEnvelope<ApiErrorDetail> {
  const detail: ApiErrorDetail = fieldErrors
    ? { error_code: errorCode, field_errors: fieldErrors }
    : { error_code: errorCode };
  return buildDetailEnvelope(traceId, responseCode, message, detail);
}
