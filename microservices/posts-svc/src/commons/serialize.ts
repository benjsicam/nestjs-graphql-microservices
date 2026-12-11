/**
 * Prepares a database record for protobuf serialization: Date values become
 * ISO-8601 strings, which is what the gateway's DateTime scalar expects.
 */
export function serialize<T extends Record<string, any>>(record: T): any {
  if (!record) return record

  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]))
}
