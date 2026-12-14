/**
 * Where the web app reaches the GraphQL API: a path on its own origin, so that the auth cookies (SameSite=Strict) go
 * with every request and no CORS is needed. The Vite dev server, nginx (docker compose) and the Gateway API route
 * (Kubernetes) forward it to the gateway's endpoint, `/`, over HTTP and WebSocket alike.
 */
export const GRAPHQL_PATH = '/graphql'
