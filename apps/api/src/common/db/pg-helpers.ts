/**
 * Shared PostgreSQL / TypeORM raw query helpers.
 * TypeORM PostgresDriver returns `[rows, rowCount]` for `UPDATE/DELETE ... RETURNING`,
 * whereas `INSERT ... RETURNING` returns `rows` directly.
 */
export function extractReturningRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) return [];
  if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0] as T[];
  }
  return result as T[];
}

export function extractPgErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}
