const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const DATE_TIME_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** A date the gateway sent (ISO 8601), in the reader's locale and time zone. */
export const DateTime = ({ value, withTime = false }: { value: string; withTime?: boolean }) => <time dateTime={value}>{(withTime ? DATE_TIME_FORMAT : DATE_FORMAT).format(new Date(value))}</time>
