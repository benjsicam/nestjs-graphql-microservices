/** The messages of the errors the service answers callers with. */
export const ERROR_MESSAGES = {
  CACHE_UNAVAILABLE: 'The cache is unavailable.',
  CONFLICTING_CHANGE: 'Conflicting change. Try again.',
  FIELD_REQUIRED: 'The field argument is required.',
  INTERNAL_ERROR: 'Internal error.',
  INVALID_CURSOR: 'Invalid cursor.',
  INVALID_DATA: 'Invalid data.',
  INVALID_JSON: (argument: string): string => `The ${argument} argument is not valid JSON.`,
  INVALID_ORDER_BY: 'The orderBy argument must be an object or a list of objects.',
  INVALID_QUERY: 'Invalid query.',
  INVALID_WHERE: 'The where argument must be an object.',
  BATCH_TOO_LARGE: (max: number): string => `A batch takes at most ${max} values.`,
  RECORD_EXISTS: 'Record already exists.',
  RECORD_NOT_FOUND: 'Record not found.',
  RELATED_RECORD_MISSING: 'A related record does not exist.',
  RELATION_VIOLATION: 'The change would break a relation.',
  SERVICE_UNAVAILABLE: 'Service unavailable.',
  WHERE_REQUIRED: 'A where argument is required.',
  NOT_ALLOWED: 'You are not allowed to modify this comment.'
} as const
