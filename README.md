# React + NestJS GraphQL Microservices

A full-stack blogging app in one [monorepo](https://monorepo.tools/): a [React](https://react.dev/) web app, a [GraphQL](https://graphql.org/) API gateway and [gRPC](https://grpc.io/) microservices, all in TypeScript and built with the [NestJS](https://nestjs.com/) framework on the back end. It is meant for learning and as a starting point for new projects.

## Features

- **Web app**: a React single-page app built with [Vite](https://vite.dev/): sign up, log in, reset a forgotten password, manage the account, and write, edit and comment on posts, with new posts and comments appearing live.
- **GraphQL API gateway**: a code-first schema served on [Fastify](https://fastify.dev/), with subscriptions over WebSocket, [DataLoader](https://github.com/graphql/dataloader) batching, Prisma-style filtering and sorting, and Relay-style pagination.
- **gRPC microservices**: users, posts, comments and mail, each a NestJS app with its own PostgreSQL database and [Protocol Buffers](https://protobuf.dev/) contracts.
- **Security**: HTTP-only cookie auth with rotating refresh tokens, CSRF and CORS protection, Redis-backed rate limits, operation limits and error masking.
- **Operations**: [OpenTelemetry](https://opentelemetry.io/) distributed tracing from the gateway to the databases, structured JSON logs with request and trace ids across services, gRPC and HTTP health checks, PgBouncer connection pooling and a Redis read cache.
- **Delivery**: [Vitest](https://vitest.dev/) suites with a coverage gate, [GitHub Actions](https://github.com/features/actions) CI, Docker Compose for local runs, and [Kustomize](https://kustomize.io/) manifests deployed to dev, staging and prod.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Web app | React, Vite, [TanStack Query](https://tanstack.com/query), [React Router](https://reactrouter.com/), [GraphQL Code Generator](https://the-guild.dev/graphql/codegen), nginx |
| API gateway | NestJS, [GraphQL Yoga](https://the-guild.dev/graphql/yoga-server) on Fastify, [`graphql-ws`](https://github.com/enisdenjo/graphql-ws), DataLoader, Passport + JWT |
| Microservices | NestJS, gRPC, Protocol Buffers, [Prisma ORM](https://www.prisma.io/orm), [Pug](https://pugjs.org) (mail templates) |
| Data | [PostgreSQL](https://www.postgresql.org/), [PgBouncer](https://www.pgbouncer.org/), [Redis](https://redis.io/) |
| Observability | [OpenTelemetry](https://opentelemetry.io/) (Node.js SDK, OTLP, [Collector](https://opentelemetry.io/docs/collector/)), [Jaeger](https://www.jaegertracing.io/), [pino](https://getpino.io/) |
| Tooling | TypeScript, [SWC](https://swc.rs/), ESLint, Vitest, GNU Make |
| Delivery | Docker, Docker Compose, [Mailpit](https://mailpit.axllent.org), GitHub Actions, GitHub Container Registry, Kubernetes with Kustomize |

## Contents

- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Layers](#layers)
- [Logging and Errors](#logging-and-errors)
- [Tracing](#tracing)
- [Health Checks](#health-checks)
- [Testing](#testing)
- [Deployment](#deployment)
- [License](#license)

## Getting Started

### Prerequisites

Install the following on your machine:

1. [Node.js](https://nodejs.org/) 24.9 or later
2. [Docker](https://www.docker.com/) with Docker Compose
3. GNU Make (preinstalled on macOS and most Linux distributions; on Windows, use WSL)

### Running

1. In a terminal, go to the project's root folder and run `make start` (or `npm start`, which calls it). It installs the npm dependencies of every package, lints and compiles the code, builds the Docker images and starts everything with Docker Compose.

2. Once it is done, the web app runs on [http://localhost:8080](http://localhost:8080), the GraphQL API on [http://localhost:3000](http://localhost:3000) and GraphiQL on [http://localhost:3000/graphiql](http://localhost:3000/graphiql). Subscriptions use the `graphql-ws` protocol on the same endpoint. Sample operations to paste into GraphiQL are in [`api-gateway/src/graphql/examples.graphql`](api-gateway/src/graphql/examples.graphql).

   Mailpit catches every email the app sends: read them on [http://localhost:8025](http://localhost:8025). Password reset links lead to the web app.

   Jaeger shows the trace of every request on [http://localhost:16686](http://localhost:16686) (see [Tracing](#tracing)).

3. To work on the web app with hot reload, keep the stack running and run `make web-dev`: the Vite dev server on [http://localhost:5173](http://localhost:5173) forwards `/graphql` to the gateway on port 3000 (or `GATEWAY_URL`). The gateway's `PASSWORD_RESET_URL` still points at port 8080.

4. To call the API from another client, send JSON (`content-type: application/json`) or add an `x-graphql-yoga-csrf` header (see [Security](#security)).

5. Run `make docker-teardown` to stop and remove the containers.

### Make Targets

The root `Makefile` holds the project-wide tasks. Run `make help` to list them. The root `package.json` scripts call the same targets.

| Target | npm script | What it does |
| --- | --- | --- |
| `make install` | `npm run install` | Installs npm dependencies in the web app, the gateway and every microservice |
| `make lint` | `npm run lint` | Lints every package and fixes what ESLint can fix |
| `make build` | `npm run build` | Copies the shared `.proto` files into every gRPC package and compiles every package |
| `make schema` | — | Writes the gateway's schema to `api-gateway/schema.graphql` and regenerates the web app's GraphQL types |
| `make web-dev` | — | Runs the web app's dev server on port 5173, forwarding `/graphql` to the gateway |
| `make docker-build` | `npm run docker:build` | Builds the Docker images |
| `make docker-start` | `npm run docker:start` | Starts all containers with Docker Compose |
| `make docker-teardown` | `npm run docker:teardown` | Stops and removes the containers |
| `make start` | `npm start` | Runs install, lint, build, docker-build and docker-start in order |
| `make proto-docs` | `npm run docs:proto-gen` | Generates `docs/proto/docs.md` from the `.proto` files |
| `make jwt-secret` | `npm run jwt:secret` | Prints a random secret for the `JWT_*_SECRET` variables |

## Project Structure

```text
.
├── _proto/                  # Shared .proto files, copied into every gRPC package by `make build`
├── api-gateway/             # NestJS GraphQL API gateway (schema.graphql is generated from the code)
├── microservices/
│   ├── users-svc/           # Users and authentication data (PostgreSQL + Prisma)
│   ├── posts-svc/           # Posts (PostgreSQL + Prisma)
│   ├── comments-svc/        # Comments (PostgreSQL + Prisma)
│   └── mailer-svc/          # Renders and sends account emails over SMTP
├── web-app/                 # React + Vite single-page app, served by nginx
├── k8s/                     # Kustomize base and dev, staging and prod overlays (and the OpenTelemetry Collector's config)
├── docs/                    # Diagrams and the generated gRPC API docs
├── .github/workflows/       # CI, Kubernetes manifest checks and deployment
├── docker-compose.yaml      # Runs the whole stack locally
└── Makefile                 # Project-wide tasks (`make help` lists them)
```

## Architecture

The web app talks only to the GraphQL API gateway, which exposes the microservices behind it as one graph. The gateway's resolvers call the gRPC microservices, whose services and messages are defined with [Protocol Buffers](https://protobuf.dev/) in `_proto/`. Each microservice fulfills its requests, whether they are database operations or calls to other systems such as an SMTP server. The gRPC API reference is generated into [`docs/proto/docs.md`](docs/proto/docs.md).

### Architecture Diagram

![Architecture Diagram](https://raw.githubusercontent.com/benjsicam/react-nestjs-graphql-microservices/main/docs/img/archi-diagram.png)

This architecture implements the following microservice design patterns:

1. [Microservice Architecture](https://microservices.io/patterns/microservices.html)
2. [Subdomain Decomposition](https://microservices.io/patterns/decomposition/decompose-by-subdomain.html)
3. [Externalized Configuration](https://microservices.io/patterns/externalized-configuration.html)
4. [Remote Procedure Invocation](https://microservices.io/patterns/communication-style/rpi.html)
5. [API Gateway](https://microservices.io/patterns/apigateway.html)
6. [Database per Service](https://microservices.io/patterns/data/database-per-service.html)

### Graph Model

Designing a GraphQL API starts with [graph theory](https://en.wikipedia.org/wiki/Graph_theory) and graph data modeling: as the GraphQL documentation recommends, [think in graphs](https://graphql.org/learn/thinking-in-graphs/). The graph data model of this project is shown below.

![Graph Model](https://raw.githubusercontent.com/benjsicam/react-nestjs-graphql-microservices/main/docs/img/graph-model.png)

1. Users write both posts and comments, so a user is the author of posts and comments.
2. A post is authored by a user, and comments can be submitted on it.
3. A comment is authored by a user and belongs to a post.

## Layers

### Web Layer

`web-app/` is a single-page blog built with [React](https://react.dev/) and [Vite](https://vite.dev/): sign up, log in and out, forgot and reset password, the account (profile, email, password, deletion), the feed of published posts with title search, a post with its comments, writing, editing, drafting and deleting posts, editing and deleting comments, and each author's page. New posts and comments appear live, through the `postAdded` and `commentAdded` subscriptions.

- **Same origin.** The app calls the API at `/graphql` on its own origin, so the `SameSite=Strict` auth cookies go with every request and no CORS is needed. The Vite dev server, nginx (Docker Compose) and the Kubernetes HTTPRoute forward `/graphql` to the gateway's `/`, over HTTP and WebSocket alike, keeping the `Host` header (the gateway accepts a subscription's WebSocket only from a page on its own host).
- **Sessions.** An operation refused with `UNAUTHENTICATED` triggers one `refreshToken` call, however many failed together (a refresh token works only once), and is sent again; if the refresh fails, the app shows the user as logged out.
- **Typed operations.** The gateway's tests keep its schema in [`api-gateway/schema.graphql`](api-gateway/schema.graphql) (the test fails when the file no longer matches the code). [GraphQL Code Generator](https://the-guild.dev/graphql/codegen) types every operation in `web-app/src` against it into `web-app/src/graphql/generated/`, which is committed; CI fails when either is out of date. After changing the schema or an operation, run `make schema`.
- **Data.** [TanStack Query](https://tanstack.com/query) caches the results; lists load a page at a time with the connections' cursors. Routing is [React Router](https://reactrouter.com/).
- **Serving.** The image is [nginx-unprivileged](https://github.com/nginx/docker-nginx-unprivileged): non-root, read-only root filesystem, a Content-Security-Policy that allows only the app's own origin, hashed assets cached for a year and `index.html` revalidated on every visit.

### API Layer

`api-gateway/` is a [NestJS](https://docs.nestjs.com/graphql/quick-start) GraphQL API. It listens for client requests and calls the right microservices to fulfill them.

The gateway is [code first](https://docs.nestjs.com/graphql/quick-start#code-first): the schema is generated from the decorated model, input and args classes and the resolvers in `api-gateway/src`, and served by [GraphQL Yoga](https://the-guild.dev/graphql/yoga-server) on Fastify, with subscriptions over WebSocket ([`graphql-ws`](https://github.com/enisdenjo/graphql-ws)).

#### Batching (DataLoader)

Related records are loaded with [DataLoader](https://github.com/graphql/dataloader), so a field nested in a list costs one call to a microservice, not one per item (the N+1 problem):

- `Post.author`, `Comment.author` and `Comment.post` load by id: the authors of a page of 100 posts take one `findMany` (`id in [...]`) to users-svc.
- `User.posts`, `User.comments` and `Post.comments` load a page per parent: the posts of a page of users take one `findManyBatch` to posts-svc, which runs the same query (search, filter, order and page size) for each user. Fields with different arguments are batched apart.

At most 100 keys go in one call. The loaders belong to one operation (its GraphQL context), never to the gateway, so nothing one user loads is served to another. Each root field of a mutation, and each event of a subscription, gets loaders of its own, so it never sees a record as it was before a change. The code is in `api-gateway/src/loaders/`.

#### Security

The gateway authenticates with HTTP-only cookies, so it guards against other sites using them:

- **CSRF**: a GraphQL request must be JSON (`content-type: application/json`) or carry an `x-graphql-yoga-csrf` header. Browsers send neither cross-site without a CORS preflight.
- **CORS**: only the origins in `CORS_ORIGINS` (comma-separated, e.g. `https://app.example.com`) may call the API from a browser, with credentials. None by default: GraphiQL, on the gateway's own origin, needs none. The cookies are `SameSite=Strict`, so a front end on another origin must be on the same site (e.g. `app.example.com` for `api.example.com`).
- **WebSockets**: a subscription socket opened from a page on another origin that is not allowed is refused.
- **Cookies**: `HttpOnly`, `SameSite=Strict`, and `Secure` when `NODE_ENV=production`.
- **Refresh tokens**: each login starts a session in Redis that holds its one valid refresh token. Refreshing replaces the token, so each works once; a token used a second time (a copy, possibly stolen) revokes its session. Logging out revokes the session, so the refresh cookie stops working even if it was copied. Logging out does not revoke the access token, which stays valid until it expires (30 minutes).
- **Forgotten password**: `forgotPassword` emails a link to reset the password, and always answers `true`, before the account is even looked up, so that neither the answer nor its timing tells whether an email has an account. The link carries a 256-bit random token that Redis keeps only as a SHA-256 hash; it works once, for 30 minutes, and a newer link, a password change or an email change revokes it. `resetPassword` sets the new password with the token and revokes every session and access token of the account, and clears its failed-login count. The link leads to `PASSWORD_RESET_URL`, the web app's page that reads the `token` query parameter and calls `resetPassword`.
- **Email or password change**: revokes every session and every access token of the account at once, on every device, through a per-account token version in Redis that each token carries (`ver` claim) and that every authenticated request checks. The session that made the change gets new cookies and stays signed in.
- **Rate limits** (in Redis, so shared by every gateway replica): `login` 50 attempts per client address, and failed logins only: 10 per account and address, and 100 per account from every address, per 15 minutes (so that someone else's wrong passwords lock an account's owner out only after the higher limit, and resetting the password clears it), `signup` 10 per address per hour, `refreshToken` 120 per address per 15 minutes, `updateEmail` and `updatePassword` together 10 per account per 15 minutes (both check the current password), `forgotPassword` 10 per address and 3 per account (email as typed) per hour, so that no inbox gets flooded, and `resetPassword` 20 per address per 15 minutes. The per-account count is for the email as typed, existing or not, so the limit does not reveal which accounts exist, and a successful login clears it. A reset link that fails before the password is saved (a service down) works again until its original deadline, unless it was revoked meanwhile. Each login attempt reserves a failure against both account limits at once (all or nothing) before its password is checked, so parallel attempts cannot slip past a limit; a login that works clears the counts, and one a service error ends gives its reservation back. Over a limit, the API answers HTTP 429 with `Retry-After` and `extensions.code` `TOO_MANY_REQUESTS`. Behind a proxy, set `TRUST_PROXY` (a hop count such as `1`, or the proxies' addresses or CIDRs) so that the client's address is taken from `X-Forwarded-For`; otherwise every client shares the proxy's address. Limits are in `api-gateway/src/auth/rate-limiter.ts`.
- **Limits**: request bodies and WebSocket messages up to 1 MiB; operations up to 1000 tokens, depth 10, 15 aliases and 50 directives; connection pages of 1 to 100 records (25 by default).
- **Errors**: errors the client caused (bad input, 401/403, records not found or not theirs) are shown with an `extensions.code`; anything else is replaced with `Unexpected error.` and the request's id (`extensions.requestId`), and logged in full (see [Logging and errors](#logging-and-errors)).
- **Production** (`NODE_ENV=production`): no introspection, no field suggestions in errors, no GraphiQL.
- Security headers on every response (`@fastify/helmet`).

### Microservice Layer

The microservices in `microservices/` are NestJS apps that serve [gRPC](https://grpc.io/) through [NestJS microservices](https://docs.nestjs.com/microservices/grpc). [Protocol Buffers](https://protobuf.dev/) are the data interchange format between the client (the GraphQL API gateway) and the servers (the microservices). `users-svc`, `posts-svc` and `comments-svc` each own one part of the graph model and its database; `mailer-svc` sends email.

#### Mail

The gateway emails users about what happens to their account, through `mailer-svc`, which renders a [Pug](https://pugjs.org) template (in `microservices/mailer-svc/src/templates`) and sends it over SMTP:

| Action | Template | To |
| --- | --- | --- |
| `signup` | `welcome` | the new account |
| `forgotPassword` | `password-reset` (the reset link) | the account, if the email has one |
| `resetPassword`, `updatePassword` | `password-changed` | the account |
| `updateEmail` | `email-changed` and `email-changed-previous` | the new address and the previous one, so that its owner learns of a change they did not make |
| `updateProfile` | `profile-updated` (the fields that changed) | the account |

Emails never hold up or fail the user's action: the gateway sends them after answering, and an email that cannot be sent (the mailer or the SMTP server is down, slow or refuses it) is logged with its template and the reason, never with the address or the data. `mailer-svc` sends only its known templates, to a single address, with the fields each template declares (anything else is dropped), and escapes what users typed. SMTP is configured with `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`true` for TLS from the start, usually port 465; otherwise STARTTLS, port 587), `SMTP_USER` and `SMTP_PASS` (leave unset for a server that needs no login) and `MAIL_FROM`. Docker Compose runs [Mailpit](https://mailpit.axllent.org), which catches every email: read them on [http://localhost:8025](http://localhost:8025).

### Persistence Layer

[PostgreSQL](https://www.postgresql.org/) is the database and [Prisma ORM](https://www.prisma.io/orm) the object-relational mapper (ORM). Each database-backed microservice (users, posts, comments) owns its own database and keeps its schema in `prisma/schema.prisma`, with migrations under `prisma/migrations`. [Redis](https://redis.io/) backs GraphQL subscriptions and the gateway's security state, and a second Redis caches records for the services (see [Caching](#caching)).

#### Filtering and Sorting

List fields (`users`, `posts`, `myPosts`, `comments`, and the `posts` and `comments` of a user or post) and the `*Count` queries take a `where` argument, and list fields also take `orderBy`. Both mirror Prisma Client's inputs, so the gateway passes them to the microservices unchanged, as JSON in the `commons.Query` gRPC message:

```graphql
{
  users(
    where: { OR: [{ name: { contains: "jane", mode: insensitive } }, { age: { gte: 30 } }] }
    orderBy: [{ createdAt: desc }]
    first: 10
  ) {
    edges { node { id name } }
    pageInfo { endCursor hasNextPage }
  }
}
```

Each model has its own `*WhereInput` (`AND`, `OR`, `NOT` and a filter per field: `StringFilter`, `UuidFilter`, `IntFilter`, `BoolFilter` or `DateTimeFilter`) and `*OrderByInput`. The `q` argument is shorthand for a case-insensitive `contains` on the model's main text field (`name`, `title` or `text`). Scoping that the gateway adds, such as the author in `myPosts`, is combined with the client's `where` using `AND`. Pagination is Relay-style (`first`/`after`, `last`/`before`) on top of Prisma's cursor pagination; mixing the two directions, or `last` without `before`, is refused with `BAD_USER_INPUT`.

Each email has one account: users-svc keeps a unique index on it, so two signups (or email changes) racing for one email get `Email taken` for the second.

Drafts are private: `posts`, `postCount`, `post` and `User.posts` show a draft only to its author (sign-in is optional on the post queries; an access token that no longer works answers `UNAUTHENTICATED`, so the client refreshes). `User.email` is shown only to the user themselves, and null to anyone else; users cannot be filtered or sorted by email.

The microservices expose Prisma-style RPCs (`findMany`, `findUnique`, `findFirst`, `count`, `create`, `update`, `deleteMany`). Prisma Client validates every `where` and `orderBy`; invalid ones are answered with `INVALID_ARGUMENT`.

#### Migrations

Containers apply pending migrations with `prisma migrate deploy` when they start. Set `DB_MIGRATE=false` to run them separately instead, for example from a Kubernetes Job, with `npm run prisma:migrate`. To change a schema, edit `prisma/schema.prisma` and run `npm run prisma:migrate:dev -- --name <change>` against a development database.

The services read the connection from `DATABASE_URL`, or build it from `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` and `DB_SCHEMA`.

#### Connection Pooling

[PgBouncer](https://www.pgbouncer.org/) sits between the services and PostgreSQL, in transaction pooling mode: a Postgres connection is lent to a client only for the length of a transaction, so many service replicas share a small, capped number of server connections. Services keep their connections to PgBouncer when Postgres restarts or fails over; PgBouncer reconnects behind them, and queued queries wait up to `QUERY_WAIT_TIMEOUT` instead of failing at once.

- **Docker Compose** runs one pooler per database (`users-pgbouncer`, `posts-pgbouncer`, `comments-pgbouncer`) on that database's private network.
- **Kubernetes** runs a `pgbouncer` Deployment in front of the external database, reachable only from users-svc, posts-svc and comments-svc (see [k8s/README.md](k8s/README.md#connection-pooling)).
- **CI** runs the integration suites through PgBouncer too.

The services use two addresses:

| Variable | Points at | Used by |
| --- | --- | --- |
| `DB_HOST`/`DB_PORT` (or `DATABASE_URL`) | PgBouncer | Prisma Client at runtime |
| `DB_DIRECT_HOST`/`DB_DIRECT_PORT` (or `DIRECT_DATABASE_URL`) | PostgreSQL | `prisma migrate deploy` (via `prisma.config.ts`) |

Migrations bypass the pooler because Prisma Migrate holds a session-level advisory lock and needs one server session for the whole run. Without `DB_DIRECT_HOST`, migrations use `DB_HOST`, which is right when there is no pooler.

The pooled URL needs no `pgbouncer=true`: that flag was for Prisma's old query engine and PgBouncer before 1.21. Prisma's `pg` driver adapter sends unnamed statements and qualifies the schema in each query, which transaction pooling handles as-is; PgBouncer also has `max_prepared_statements` set. If the flag is present, the services drop it.

#### Caching

users-svc, posts-svc and comments-svc cache their records by id in Redis, for `CACHE_TTL_SECONDS` (300 by default), shared by every replica of a service. These are the reads made most: the gateway looks up the signed-in user on every authenticated request, and the author of each post and comment, and the post of each comment, it returns. Both ways of reading by id go through the cache: `findUnique`, and a `findMany` whose `where` is only `{ id: { in: [...] } }` (no `select`, `orderBy` or cursor, and a page that holds every id), as a batch of lookups by id sends. A batch takes one `MGET`, and one database query for the records the cache does not hold. Each service caches only its own records, next to its database, and uncaches them in the same code that writes them, so no other component has to know when a record changes.

- **Writes.** `update` and `deleteMany` mark the records they change in Redis before writing (for 60 seconds, longer than a database call can take, renewed after the write), and a marked record is neither served from the cache nor cached again. So a read that started before a write cannot cache what it read once the write is done, on any replica (unless that read took longer than the 60 seconds), and a record is not served older than its last write. `deleteMany` works in batches of 1,000: it looks up the ids that its `where` matches, marks them, and deletes exactly those, until a batch is not full. `create` needs nothing: no miss is cached.
- **Failures.** Reads fail open: while Redis is down or slow (500 ms), they read the database, and one warning is logged when the cache goes away and one line when it is back. Writes that change cached records fail closed: if they cannot mark the records, they do not happen, and answer `UNAVAILABLE`, so that Redis coming back can never serve a record from before them. Creating records and every read keep working without Redis.
- **Not cached, on purpose:**
  - The password hash. `findUnique` and `findMany` of users-svc leave it out, cached or not (`findMany` returns it only when its `select` asks for it); login and the current-password checks of `updateEmail` and `updatePassword` ask for it with `findFirst`, from the database. The signed-in user that the gateway keeps for a request no longer carries it either.
  - Revocation state: the per-account token versions, refresh sessions and password reset tokens stay in the gateway's Redis and are read on every request, so a cached user can never outlive a sign-out, a password change or a revoked token. A deleted account is uncached when it is deleted, so its tokens stop working at once.
  - Lists and counts (any other `findMany`, `findFirst`, `count`): their keys would be every possible `where`, `orderBy` and cursor, and any write could change any of them. Their indexes in Postgres serve them.
- **Separate Redis.** The cache uses a Redis of its own (`entity-cache` in Docker Compose and Kubernetes), bounded with `maxmemory` and `allkeys-lru`, without persistence. The gateway's Redis must never evict (`noeviction`): an evicted token version would make revoked tokens valid again. Keys are prefixed with the service (`users-svc:user:v1:<id>`), and the `v1` changes with what is cached, so that two versions of a service never read each other's records during a rollout.

## Logging and Errors

Every service logs with [pino](https://getpino.io/) (through [`nestjs-pino`](https://github.com/iamolegga/nestjs-pino)): one JSON object per line on stdout, for Docker or the cluster's log collector, with the level as a word, an ISO timestamp, the service's name, the host, the request id and, within a traced request, its `trace_id`, `span_id` and `trace_flags` (see [Tracing](#tracing)).

| Variable | Values | Default |
| --- | --- | --- |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` | `info` |
| `LOG_FORMAT` | `json`, or `pretty` for a terminal ([`pino-pretty`](https://github.com/pinojs/pino-pretty)) | `pretty` when `NODE_ENV=development`, `json` otherwise |
| `GRPC_TIMEOUT_MS` (gateway) | Deadline of each call to a microservice, in milliseconds | `10000` |

- **Request ids**: the gateway takes the id from an `X-Request-Id` header (from a proxy in front of it, or the client) when it is usable (up to 128 letters, digits and `._:-`), or makes one, and answers it in the `X-Request-Id` response header. It sends it to the microservices in the `x-request-id` gRPC metadata of every call, so every log line of a request, in every service, carries the same `requestId`. Each subscription operation over WebSocket gets one of its own.
- **Gateway**: one line per HTTP request once it is answered (method, path without the query string, client address, user agent, status, duration), at `warn` for 4xx and `error` for 5xx; the health probes are not logged. Failed logins (with a hash of the email, never the email), exceeded rate limits (`rateLimit`, `limit`, `windowMs`), reused refresh tokens and failed readiness checks are logged as warnings. With `LOG_LEVEL=debug`, GraphQL Yoga also logs a summary of each operation.
- **Microservices**: one line per gRPC call (method, status, duration), at `debug` for health checks. Requests and responses are never logged, since they hold personal data.
- **Redaction**: passwords, tokens, cookies and authorization headers are replaced with `[Redacted]` wherever they appear in a logged object.
- **Errors**: the microservices answer every error with a gRPC status: query mistakes are `INVALID_ARGUMENT`, and Prisma errors get their own (a missing record `NOT_FOUND`, a duplicate `ALREADY_EXISTS`, a missing related record `FAILED_PRECONDITION`, a write conflict `ABORTED`, an unreachable or overloaded database `UNAVAILABLE`); anything else is `INTERNAL`. Their messages are the services' own, never Prisma's or the database's. The caller's mistakes are logged as warnings, anything else as errors with the stack. The gateway shows the client errors to the client (`BAD_USER_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`) and masks anything else (see [Security](#security)), logging the original error with its stack and the GraphQL path. A microservice that is down or times out is never mistaken for a wrong password or an invalid token.
- **Crashes**: an unhandled promise rejection, an uncaught exception or a failure to start is logged at `fatal`, and the process exits with status 1 for Docker or Kubernetes to restart it. On `SIGTERM` the services close their servers and connections before exiting.

## Tracing

The gateway and every microservice are instrumented with [OpenTelemetry](https://opentelemetry.io/docs/languages/js/), so one trace follows a request from the gateway through each gRPC call to the database queries and cache commands behind it:

```text
POST /                                         api-gateway   HTTP server span (Node http), with the X-Request-Id
└─ request                                     api-gateway   Fastify route
   └─ mutation createComment                   api-gateway   the GraphQL operation (Yoga plugin)
      ├─ get                                   api-gateway   Redis
      ├─ grpc.comment.CommentsService/create   api-gateway   gRPC client
      │  └─ grpc.comment.CommentsService/create  comments-svc  gRPC server
      │     └─ prisma:client:operation         comments-svc  Prisma, with its query
      │        └─ pg.query:INSERT postgres     comments-svc  the SQL sent through PgBouncer
      └─ dataloader.batch                      api-gateway   a DataLoader batch
         └─ grpc.post.PostsService/findMany ...
```

- **Startup**: each service starts the SDK in `src/instrumentation.ts`, the first import of `main.ts`, so that the libraries it traces are patched before anything loads them. The setup is in `src/tracing/tracing.ts`; `TracingModule` flushes the spans still buffered when the service shuts down.
- **What is traced**: the gateway traces HTTP and Fastify, each GraphQL operation (one span named after it, such as `query PostFeed`, over HTTP and WebSocket alike), DataLoader batches, gRPC calls and Redis commands, and the subscription events it publishes and delivers (`send postAdded` and `process postAdded`, in the trace of the mutation that published them). The microservices trace the gRPC calls they answer, Prisma operations, the SQL the `pg` driver sends (with the time spent waiting for a pooled connection) and their Redis read cache; mailer-svc adds an `smtp send` span with the template's name (`app.mail.template`). Health checks and probes are left out (the database check behind them included), and so are Redis commands and queries outside a request.
- **Context propagation**: the [W3C Trace Context](https://www.w3.org/TR/trace-context/) travels in the `traceparent` gRPC metadata of every call, next to the request id, and an HTTP request that arrives with a `traceparent` header (from a traced proxy in front of the gateway) continues that trace.
- **Correlation**: log lines carry the `trace_id` and `span_id` they were written in. The gateway's HTTP spans carry the `X-Request-Id` the client got (`http.response.header.x-request-id`) and the microservices' spans the id they received (`rpc.request.metadata.x-request-id`), so the request id quoted in an `Unexpected error.` leads to its trace. Unexpected errors are recorded on their span, which marks the trace as failed; the client's own mistakes are not.
- **Privacy**: spans never hold GraphQL documents, variables, gRPC messages or emails. Redis spans name the command only (keys hold email and client addresses), and SQL is recorded as Prisma sends it, with its parameters as placeholders.
- **Export**: spans go over OTLP to the [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/), which batches, retries and forwards them to the tracing backend: Jaeger in Docker Compose, any OTLP backend in Kubernetes (see [k8s/README.md](k8s/README.md#tracing)). The collector's pipeline is [`k8s/base/otel-collector/config.yaml`](k8s/base/otel-collector/config.yaml), shared by both.

The SDK reads the standard [OpenTelemetry environment variables](https://opentelemetry.io/docs/specs/otel/configuration/sdk-environment-variables/); the common ones:

| Variable | Values | Default |
| --- | --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | The collector's OTLP endpoint | `http://localhost:4318` (Docker Compose and Kubernetes set `http://otel-collector:4318`) |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `http/protobuf`, `http/json` or `grpc` | `http/protobuf` |
| `OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG` | `parentbased_traceidratio` and a ratio from 0 to 1 keeps that share of requests; the services follow the gateway's decision, so traces stay whole | every request (Kubernetes prod keeps 10%) |
| `OTEL_RESOURCE_ATTRIBUTES` | Extra attributes of every span, such as `deployment.environment.name=staging` | none (Kubernetes adds the environment, namespace, pod and node) |
| `OTEL_SERVICE_NAME` | Overrides the service's name (`service.name`) | the package's name |
| `OTEL_LOG_LEVEL` | Level of the SDK's own messages, logged as JSON: `none`, `error`, `warn`, `info`, `debug`, `verbose`, `all` | `warn` |
| `OTEL_SDK_DISABLED` | `true` turns tracing off | `false` |
| `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER` | Set (such as `otlp`) to also export metrics or logs | not exported: logs stay on stdout |

Run outside Docker without a collector (`npm run start:dev`), the SDK logs that it cannot export the spans; set `OTEL_SDK_DISABLED=true` to turn it off, or `OTEL_TRACES_EXPORTER=console` to print spans.

## Health Checks

Every microservice implements the standard [gRPC health checking protocol](https://github.com/grpc/grpc/blob/master/doc/health-checking.md) (`grpc.health.v1.Health`):

- The empty service name, or the service's own name (such as `user.UsersService`), reports readiness: `SERVING` only when its database answers.
- The `liveness` service name reports that the process is up without touching the database.

Docker Compose checks them with [grpc_health_probe](https://github.com/grpc-ecosystem/grpc-health-probe), and the Kubernetes manifests use native gRPC probes (`liveness` for the liveness probe, the default for readiness).

The API gateway serves `GET /healthz` (liveness) and `GET /readyz`, which returns 200 only when every microservice reports `SERVING` and 503 with each service's status otherwise.

## Testing

Each package has a [Vitest](https://vitest.dev/) suite that fails below 90% statement, branch, function or line coverage:

```bash
npm run test:coverage
```

The database-backed services also have integration suites that run against a real PostgreSQL database and Redis (`REDIS_HOST`, `REDIS_PORT`; apply the migrations first). They check that records are cached, and are not served from the cache after an update or a delete:

```bash
npm run prisma:migrate
npm run test:integration
```

The web app's suite renders the whole app in [jsdom](https://github.com/jsdom/jsdom) with [Testing Library](https://testing-library.com/), answering its GraphQL requests with per-operation fakes and publishing subscription events in memory, and covers every page and flow: signup, login, logout, session expiry and refresh, password reset, the account forms, the feed, search, paging, live posts and comments, and writing, editing and deleting posts and comments.

The tracing setup is tested with an in-memory exporter: the GraphQL operation spans and their children, the log lines' trace ids, the errors recorded on spans, the mail span, and what each service instruments and leaves out.

The gateway's suite starts the whole GraphQL application in-process with in-memory fakes of the microservices and Redis ([`ioredis-mock`](https://github.com/stipsan/ioredis-mock), which runs the Lua scripts), sends its GraphQL operations over HTTP with [Supertest](https://github.com/forwardemail/supertest) (subscriptions over a `graphql-ws` WebSocket), and covers queries, mutations, auth cookies, refresh token rotation and revocation, revocation on email and password change, password resets, the emails of each action, rate limits, CSRF prevention, CORS, limits, error masking, subscriptions and the health endpoints. It also checks the sample operations in `api-gateway/src/graphql/examples.graphql` against the schema and the operation limits, and the gateway's behaviour with `NODE_ENV=production`.

[GitHub Actions](.github/workflows/ci.yml) runs lint, build, unit tests with the coverage gate and the integration suites for every package, checks that the web app's generated GraphQL types are current, then builds the Docker Compose stack, waits for every health check to pass, and checks that a signup's trace reaches Jaeger with the gateway's, users-svc's and mailer-svc's spans. [Another workflow](.github/workflows/k8s.yml) builds every Kustomize overlay and validates it with kubeconform. All CI/CD runs on GitHub Actions.

## Deployment

Everything runs in containers. Each package has a Dockerfile, and the Docker Compose file runs the whole stack on any machine. For production, [k8s/](k8s/README.md) has Kustomize manifests with dev, staging and prod overlays, horizontal (CPU) and vertical (memory) autoscaling, and hardened pod settings; see its README for prerequisites and sizing. The manifests run an OpenTelemetry Collector that forwards traces to the backend of your choice. [Istio](https://istio.io/) or another service mesh adds per-request gRPC load balancing and traffic metrics.

### Continuous Delivery

The [Deploy workflow](.github/workflows/deploy.yml) starts when CI passes on `main` (or by hand from the Actions tab, for the tip of `main`):

1. It builds the six images and pushes them to GitHub Container Registry as `ghcr.io/benjsicam/react-nestjs-graphql-microservices/<service>`, tagged with the full commit SHA and `latest`, with signed build provenance (`gh attestation verify oci://<image>:<sha> -R benjsicam/react-nestjs-graphql-microservices`).
2. It deploys to the `dev`, then `staging`, then `prod` [GitHub Environment](https://docs.github.com/actions/deployment/targeting-different-environments/using-environments-for-deployment): for each it [writes the secret files, pins every image to the commit and applies the Kustomize overlay](.github/workflows/deploy-environment.yml) (namespaces `dev`, `stg` and `prod`), then waits for every Deployment to roll out.

One-time setup in the repository's **Settings**:

- **Environments**: create `dev`, `staging` and `prod`. Limit their deployment branches to `main`, and add required reviewers to `staging` and `prod` so those rollouts wait for an approval. Without reviewers, a green `main` goes all the way to production.
- **Environment secrets**, in each of the three:

  | Secret | Contents |
  | --- | --- |
  | `KUBE_CONFIG` | A kubeconfig (plain YAML) for that cluster, ideally for a service account allowed to manage only that namespace's workloads, config and secrets |
  | `DATABASE_ENV` | The contents of `secrets/database.env` (see `k8s/overlays/<env>/secrets/database.env.example`) |
  | `CACHE_ENV` | The contents of `secrets/cache.env` |
  | `ENTITY_CACHE_ENV` | The contents of `secrets/entity-cache.env` (the read cache's own Redis) |
  | `JWT_ENV` | The contents of `secrets/jwt.env` |
  | `SMTP_ENV` | The contents of `secrets/smtp.env` |

  An optional `APP_URL` environment variable is shown as the deployment's link.
- **Packages**: GitHub Container Registry packages start private. Either make the six packages public, or give each namespace an image pull secret for `ghcr.io` (a token with `read:packages`) and reference it from the service accounts.

## License

This project is licensed under the [MIT License](LICENSE).
