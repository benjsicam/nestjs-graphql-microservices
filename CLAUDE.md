# NestJS GraphQL microservices blog

NestJS 11 with GraphQL Yoga (api-gateway) and NestJS gRPC microservices (users, posts, comments, mailer), Prisma and PostgreSQL behind PgBouncer, Redis, a React web app. The API is GraphQL (code first).

This repository is one of four implementations of the same blog, with `react-nestjs-rest-microservices`, `react-golang-rest-microservices` and `react-golang-graphql-microservices`. They keep the same behaviour,
limits and conventions, listed below. When you change one of them here, make the same change in the other three, or say why not.

## Layout

- `api-gateway/src`: the GraphQL gateway: resolvers per type, auth, `graphql/errors.ts` (error codes and messages), `graphql/input-limits.ts` (input limits; `graphql/limits.ts` holds the query size and depth limits), `comments/comment-visibility.ts`, `logging/`, `tracing/`
- `microservices/*-svc`: the gRPC services; each has its Prisma schema and migrations in `prisma/`
- `_proto`: the shared .proto files: edit them here, then `make copy-protos` copies them into every package's `src/_proto`, and `make proto-docs` regenerates `docs/proto/docs.md`
- `web-app`: React app; `src/app/limits.constants.ts` mirrors the gateway's limits

## Commands

- `make install`, `make build`, `make lint`: every package
- `npm test`, `npm run test:coverage`, `npm run typecheck`: in a package; the gateway's e2e specs run every operation against a fake backend
- `npm run test:integration`: in `microservices/comments-svc`: against a real PostgreSQL and Redis
- `make schema`: after changing a resolver or model: rewrites `api-gateway/schema.graphql` and the web app's GraphQL types (CI fails when they are stale)
- `make docker-start`: the whole stack in Docker Compose

CI runs lint, type check, unit tests with coverage thresholds, `npm audit --omit=dev --audit-level=high`, the integration tests against PostgreSQL, the web app's GraphQL types being current, and Compose smoke tests (tracing included). Dependabot opens weekly grouped updates for every ecosystem.

## Shared rules

### Input limits

The gateway refuses a longer value with `BAD_USER_INPUT`, and the web app's forms set the same `maxLength`/`max`:

| Field | Limit |
| ----- | ----- |
| name | 1 to 100 characters |
| email | at most 254 characters |
| password | 8 characters to 72 bytes (bcrypt reads 72 bytes at most: a longer password is refused, never cut short) |
| age | 0 to 150 |
| post title | 1 to 200 characters |
| post body | at most 20000 characters |
| comment | 1 to 2000 characters |

### Drafts and their comments

- A draft (an unpublished post) is visible to its author only: to everyone else it does not exist (`NOT_FOUND`).
- The comments of a draft are visible to the post's author only. Comments carry their post's `postDraft` and `postAuthor`,
  and every read of comments (lists, counts, by id, a user's comments, the new-comment stream or subscription) filters by
  them. Unpublishing a post hides its comments (`setPostVisibility`) before the post changes; publishing shows them after.
- Commenting on a post the user cannot see is `BAD_USER_INPUT` ("Post not found."). After creating a comment the gateway
  checks the post again, in case it was unpublished meanwhile.

### Deletes cascade

- Deleting a post deletes its comments.
- Deleting an account deletes the comments on the user's posts, the user's comments, the user's posts, then the user;
  then it clears the auth cookies and revokes every session.
- A cascade step that fails after the main delete is logged with the ids, not returned to the client.

### Errors

- Clients see a stable `code` (`BAD_USER_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
  `TOO_MANY_REQUESTS`, `INTERNAL_SERVER_ERROR`, ...) and a message written for them, kept in one place in the gateway.
- Unexpected errors are logged with their stack and trace, and reach clients with no detail: `INTERNAL_SERVER_ERROR` in
  the REST APIs, "Unexpected error." with the request id in the GraphQL ones.
- Microservices answer with gRPC status codes (`INVALID_ARGUMENT`, `NOT_FOUND`, `ALREADY_EXISTS`, `UNAVAILABLE`...),
  which the gateway maps to the codes above.

### Logging

- Structured JSON in production (pino in NestJS, slog in Go), readable text in development.
- Every line of a request carries its request id (`x-request-id`, taken from the client when usable, else new, and sent
  back) and, when traced, `trace_id` and `span_id`.
- Passwords, tokens, cookies and authorization headers are redacted wherever they appear. The mailer never logs the
  recipient or the template data (it can hold a password reset link), and replaces every email address in an SMTP
  error (servers quote the recipient) before it is logged or recorded on a span.

### Tracing

- OpenTelemetry in every service, exported over OTLP; the W3C trace context crosses gRPC calls and pub/sub events, so a
  request is one trace from the gateway to every service it reaches.
- Live events carry their publisher's trace context in their JSON (`_traceContext`): publishing is a `send <topic>`
  producer span, and each delivery a `process <topic>` consumer span of the same trace, linked to the stream's or
  subscription's own; an event a filter drops is marked `messaging.event.filtered`.
- Redis commands are spans by name only, never their arguments.
- Spans name what was done, never personal data (no emails, passwords or tokens in attributes); sending a mail is a
  client span of its own (`smtp send`, with `app.mail.template`).

### Security

- Auth cookies are HttpOnly and SameSite=Strict, and Secure in production. An access token lasts 30 minutes and a
  refresh token 48 hours, each as long as its cookie; refresh tokens are single use, and carry no email. Changing the
  password or email revokes every session; a password reset revokes them again once the password has changed.
- CSRF: a request that changes data must be JSON or carry the CSRF header; CORS allows only the configured origins.
- Signups, logins, token refreshes and password reset requests are rate limited per client address, and reset requests
  per account too, with the same answer whether or not the account exists. Failed logins count per account and client
  address (10 in 15 minutes) and per account (100), reserved before the check and cleared by a successful login, so
  that someone else's wrong passwords do not lock the owner out.
- Mail: one plain recipient per message, only the fields a template declares, `http(s)` links only, and a plain text
  alternative with every HTML mail.

### Code

- Comments say why, in full sentences; names say what.
- Every bug fix comes with a test that fails without it; new behaviour comes with tests at the level that shows it works
  (unit, integration or end to end).
- Generated files (gRPC code, OpenAPI or GraphQL schema, the web app's API types, proto docs) are committed and
  regenerated in the same change as their source.
- No build outputs or binaries in the repository.
