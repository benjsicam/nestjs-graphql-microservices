/** The messages of the errors the service answers callers with. */
export const ERROR_MESSAGES = {
  DATA_NOT_JSON: 'The template data is not JSON.',
  DATA_NOT_OBJECT: 'The template data must be a JSON object.',
  INTERNAL_ERROR: 'Internal error.',
  INVALID_FIELD: (field: string): string => `The template data has no valid ${field}.`,
  INVALID_RECIPIENT: 'The recipient must be one email address.',
  UNKNOWN_TEMPLATE: 'Unknown template.'
} as const
