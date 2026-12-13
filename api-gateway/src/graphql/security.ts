/**
 * The header that lets a request that is not JSON (a GET, or a multipart POST) through CSRF prevention. Browsers only
 * add a custom header to a cross-site request after a CORS preflight, which only allowed origins pass.
 */
export const CSRF_HEADER = 'x-graphql-yoga-csrf'

/** Largest request body, and WebSocket message, the API accepts */
export const BODY_LIMIT = 1024 * 1024

/**
 * The origins (scheme, host and port, e.g. https://app.example.com) other than the gateway's own that browsers may
 * call the API from with the user's cookies, from the comma-separated CORS_ORIGINS. None by default.
 */
export const parseOrigins = (value = ''): string[] =>
  value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)

/**
 * Whether a request from a browser page at `origin` may use the API: the page is the gateway's own (GraphiQL), or on
 * an allowed origin. Requests that carry no Origin header do not come from a cross-site page and are allowed.
 */
export const isAllowedOrigin = (origin: string | undefined, host: string | undefined, allowedOrigins: string[]): boolean => {
  if (!origin) return true

  if (allowedOrigins.includes(origin)) return true

  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

/**
 * Yoga's CORS options for a request: none for an origin that is not allowed, so that the browser refuses to share the
 * response (Yoga would allow every origin if given an empty list), and credentials for one that is.
 */
export const corsOptions =
  (allowedOrigins: string[]) =>
  (request: Request): false | { origin: string[]; credentials: boolean; methods: string[]; allowedHeaders: string[]; maxAge: number } => {
    const origin = request.headers.get('origin')

    if (!origin || !allowedOrigins.includes(origin)) return false

    return { origin: [origin], credentials: true, methods: ['GET', 'POST'], allowedHeaders: ['content-type', CSRF_HEADER], maxAge: 600 }
  }
