/**
 * Shared HTTP API contracts for PetaWarga.
 * Matches docs/architecture/API_CONTRACT.md (v1).
 * Contains pure TypeScript types only — no ORM classes.
 */

export interface LocalizedMessage {
  id: string;
  en: string;
}

export interface ResponseSchema {
  response_code: string;
  response_message: LocalizedMessage;
}

export interface ApiPagination {
  page: number;
  total: number;
  size: number;
  rows_per_page: number;
}

export interface ApiListOutput<T> {
  content: T[];
  pagination: ApiPagination;
}

export interface ApiErrorDetail {
  error_code: string;
  field_errors?: Record<string, string[]>;
}

export interface ApiEnvelope<T> {
  trace_id: string;
  response_schema: ResponseSchema;
  response_output: {
    detail: T;
  };
}

export interface ApiListEnvelope<T> {
  trace_id: string;
  response_schema: ResponseSchema;
  response_output: {
    list: ApiListOutput<T>;
  };
}

export type HealthStatus = 'ok' | 'unavailable';

export interface HealthResponse {
  status: HealthStatus;
}

export type WorkspaceVisibility = 'PRIVATE' | 'SHARED' | 'COMMUNITY';
export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type WorkspaceMemberStatus = 'ACTIVE' | 'REVOKED';

export interface AuthUserDto {
  id: string;
  email: string;
  displayName: string;
}

export interface CsrfTokenDto {
  csrfToken: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  visibility: WorkspaceVisibility;
  role: WorkspaceRole;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export const API_PREFIX = '/api/v1';
export const SESSION_COOKIE_NAME = 'pw_session';
export const PROD_SESSION_COOKIE_NAME = '__Host-pw_session';
export const PRE_AUTH_CSRF_COOKIE_NAME = 'pw_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';
export const TRACE_ID_HEADER_NAME = 'x-trace-id';
