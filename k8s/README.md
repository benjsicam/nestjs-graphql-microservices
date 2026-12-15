# Kubernetes manifests

Plain manifests composed with [Kustomize](https://kustomize.io/) (built into `kubectl`).

```
k8s/
├── base/                     # environment-agnostic
│   ├── kustomization.yaml
│   ├── network-policies.yaml # default-deny ingress, then web app and gateway <- world, services <- gateway, pgbouncer <- db services, otel-collector <- gateway and services
│   ├── web-app/              # Deployment (nginx), Service, HTTPRoute (app host, /graphql -> api-gateway), HPA, PDB, ServiceAccount
│   ├── api-gateway/          # Deployment, Service, HTTPRoute, HPA, VPA, PDB, ServiceAccount, config.env
│   ├── users-svc/            # Deployment, Service, HPA, VPA, PDB, ServiceAccount, config.env
│   ├── posts-svc/
│   ├── comments-svc/
│   ├── mailer-svc/
│   ├── pgbouncer/            # Deployment, Service, PDB, ServiceAccount, config.env
│   ├── otel-collector/       # OpenTelemetry Collector: Deployment, Service, PDB, ServiceAccount, config.yaml, config.env
│   ├── telemetry.env         # OTEL_* settings of the gateway and the services (overlays merge into it)
│   └── telemetry-patch.yaml  # adds them, and the pod's resource attributes, to those Deployments
└── overlays/
    ├── dev/                  # namespace dev,  1-3 replicas per service
    ├── staging/              # namespace stg,  2-6 replicas
    └── prod/                 # namespace prod, 3-20 replicas
        ├── kustomization.yaml  # namespace, images, secrets, patches
        ├── namespace.yaml      # Pod Security "restricted" enforced
        ├── hpa-patch.yaml      # replica bounds
        ├── route-patch.yaml    # public hostnames (API and web app)
        └── secrets/*.env.example
```

## Cluster prerequisites

* Kubernetes 1.35 or later (in-place pod resize is GA there; 1.33/1.34 have it as beta).
* [metrics-server](https://github.com/kubernetes-sigs/metrics-server), for the HorizontalPodAutoscalers.
* [Vertical Pod Autoscaler](https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler) 1.6 or later, for `InPlaceOrRecreate`.
* A [Gateway API](https://gateway-api.sigs.k8s.io/) implementation with a Gateway named `public` in `gateway-system` that has an `https` listener. TLS is terminated there (for example with cert-manager's Gateway support). Change `parentRefs` in `base/api-gateway/httproute.yaml` and `base/web-app/httproute.yaml` if yours is named differently. The implementation must support `URLRewrite` and WebSocket upgrades (Envoy Gateway, Istio, Cilium, NGINX Gateway Fabric and most others do).
* A CNI that enforces NetworkPolicy (Calico, Cilium, ...).

## Deploy

The [Deploy workflow](../.github/workflows/deploy.yml) builds the images, pushes them to GitHub Container Registry and applies these overlays to dev, staging and prod after CI passes on `main`. The main [README](../README.md#continuous-delivery) lists the GitHub Environments and secrets it needs.

To apply an overlay by hand:

```bash
cd k8s/overlays/dev
for f in secrets/*.env.example; do cp "$f" "${f%.example}"; done   # then fill in the values
kustomize edit set image api-gateway=ghcr.io/benjsicam/react-nestjs-graphql-microservices/api-gateway:<commit sha>   # and the other images
kubectl apply -k .
```

`kubectl diff -k .` shows what would change first. The `.env` files are git-ignored. In production, an operator such as External Secrets or Sealed Secrets is a better source for the `database`, `cache`, `entity-cache`, `jwt` and `smtp` Secrets than files on disk.

Postgres and Redis are not part of these manifests: use managed services or their own operators/charts, and point the `database`, `cache` and `entity-cache` secrets at them. The two Redis secrets name two different instances, because they need opposite eviction policies:

* `cache` (api-gateway): rate limits, refresh sessions, per-account token versions, password reset tokens and subscriptions. Set `maxmemory-policy noeviction`: an evicted token version would make revoked tokens valid again, and an evicted rate limit count would reset the limit.
* `entity-cache` (users-svc, posts-svc, comments-svc): the read cache of records by id. Set a `maxmemory` and `maxmemory-policy allkeys-lru`, and no persistence: everything in it can be read again from Postgres. `CACHE_TTL_SECONDS` in each service's `config.env` sets how long a record stays cached. In the `database` secret, `DB_HOST` stays `pgbouncer` and `DB_DIRECT_HOST`/`DB_DIRECT_PORT` name the Postgres server (see below).

## Web app

The web app has a host of its own (`app.example.com`, `dev.app.example.com` and `stg.app.example.com` in the overlays' `route-patch.yaml`). Its HTTPRoute sends `/graphql` to api-gateway, rewritten to the gateway's `/` (subscriptions included), and every other path to the web-app pods, so the API is on the app's own origin: the `SameSite=Strict` cookies go with every request, and the gateway needs no `CORS_ORIGINS`. Each overlay sets the gateway's `PASSWORD_RESET_URL` to the reset page on its host; keep the two in step when you change the hostname. The gateway also stays reachable on its own host, for GraphiQL outside production and for other clients.

nginx runs as UID 101 with a read-only root filesystem (its pid and temporary files go to an `emptyDir` on `/tmp`), and needs about 64 MiB.

## Connection pooling

A `pgbouncer` Deployment ([PgBouncer](https://www.pgbouncer.org/) 1.26, `edoburu/pgbouncer` image) pools connections between the services and Postgres in transaction mode.

```
users-svc / posts-svc / comments-svc ──(queries)──> pgbouncer Service ──> Postgres (DB_DIRECT_HOST)
                     └──────────(prisma migrate deploy, at startup)──────────┘
```

* It reads the upstream address and credentials from the same `database` Secret (`DB_DIRECT_HOST`, `DB_DIRECT_PORT`, `DB_USERNAME`, `DB_PASSWORD`) and routes every database name to that server. Pool settings are in `base/pgbouncer/config.env`.
* **Sizing.** Each PgBouncer pod opens at most `MAX_DB_CONNECTIONS` (30) server connections, so Postgres sees at most replicas × 30. Replicas are fixed per overlay (dev 1, staging 2, prod 3) rather than autoscaled, because adding poolers adds server connections. Keep replicas × `MAX_DB_CONNECTIONS` below the database's `max_connections`, with headroom for migrations and admin sessions. One PgBouncer process handles thousands of queries per second on a single core.
* **Resiliency.** Service pods keep their connections to PgBouncer through a database restart or failover; queries queue for up to `QUERY_WAIT_TIMEOUT` (30 s) and server connections are recycled hourly (`SERVER_LIFETIME`) and re-resolve DNS every 30 s, so a moved endpoint is picked up. Readiness asks PgBouncer, not Postgres, so a database outage doesn't empty the Service.
* **Rolling restarts.** PgBouncer 1.23+ shuts down gracefully on SIGTERM, waiting for clients to leave; the services' `pg` pools close idle connections after 10 s, and `terminationGracePeriodSeconds` is 60.
* **Network policy.** `pgbouncer-ingress` admits only users-svc, posts-svc and comments-svc on port 5432. Egress stays open, as the services still reach Postgres directly for migrations.
* **TLS.** `SERVER_TLS_SSLMODE=prefer` encrypts the hop to Postgres when it offers TLS. Set `require` or `verify-full` (with a CA file mounted from a Secret) where your database enforces it.
* Hardened like the services: UID 70 (`postgres` in the image), read-only root filesystem, no capabilities. The entrypoint renders `pgbouncer.ini` and `userlist.txt` into a memory-backed `emptyDir` at `/etc/pgbouncer`.

## Tracing

api-gateway and the microservices send their spans over OTLP/HTTP to the `otel-collector` Service in their namespace, which forwards them to your tracing backend over OTLP/gRPC.

```
api-gateway / users-svc / posts-svc / comments-svc / mailer-svc ──(OTLP, :4318)──> otel-collector ──(OTLP, :4317)──> tracing backend
```

* **Backend.** Set `TRACES_BACKEND_ENDPOINT` in `base/otel-collector/config.env` (or merge it per overlay) to any backend that takes OTLP: Jaeger, Grafana Tempo, an observability vendor's endpoint, or a cluster-wide collector your platform runs. `TRACES_BACKEND_INSECURE=true` only for an in-cluster backend without TLS. For a backend that needs an API key, add a `headers` block to the `otlp_grpc` exporter in `base/otel-collector/config.yaml` that reads it from an environment variable, and give the Deployment that variable from a Secret.
* **Sampling.** `base/telemetry.env` holds the `OTEL_*` settings of the services, and each overlay merges into it: `OTEL_TRACES_SAMPLER_ARG` is 1 (every request) in dev and staging and 0.1 in prod. The gateway decides for each request and the services follow, so a trace is never cut in half. To keep every failed or slow trace while sampling the rest, send all spans and add a `tail_sampling` processor, with a `loadbalancing` exporter in front when the collector has more than one replica, since all of a trace's spans must reach the same one.
* **Resource attributes.** `telemetry-patch.yaml` gives the gateway and the services their environment (`deployment.environment.name`, from `DEPLOYMENT_ENVIRONMENT`), namespace, pod and node through the downward API, so the collector needs no access to the Kubernetes API.
* **Resilience.** The collector refuses spans before it runs out of memory (`memory_limiter`, with `GOMEMLIMIT` below the limit), and queues and retries them while the backend is away; the services drop spans rather than slow down when the collector is unreachable. Replicas are fixed per overlay (dev 1, staging and prod 2), with a PodDisruptionBudget.
* **Network policy.** `otel-collector-ingress` admits only the gateway and the microservices on ports 4317 and 4318.
* Hardened like the services: UID 10001 (the image's user), read-only root filesystem, no capabilities, no service account token.

## Resources and autoscaling

Starting requests, sized from what each service does (users-svc idles at about 55 MiB under a 256 MiB limit):

| Service      | CPU request | Memory (request = limit) | VPA memory range | Replicas dev / stg / prod |
|--------------|-------------|--------------------------|------------------|---------------------------|
| web-app      | 50m         | 64Mi                     | none             | 1-2 / 2-4 / 3-10          |
| api-gateway  | 250m        | 384Mi                    | 256Mi - 1Gi      | 1-3 / 2-6 / 3-20          |
| users-svc    | 150m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| posts-svc    | 100m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| comments-svc | 100m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| mailer-svc   | 50m         | 160Mi                    | 128Mi - 512Mi    | 1-2 / 2-3 / 2-4           |
| pgbouncer    | 50m         | 64Mi (limit 128Mi)       | none             | 1 / 2 / 3 (fixed)         |
| otel-collector | 100m      | 256Mi                    | none             | 1 / 2 / 2 (fixed)         |

The gateway gets the most CPU because it parses and validates every GraphQL query, verifies JWTs, hashes passwords with bcrypt and fans out to every service.

**Horizontal and vertical scaling split by resource.** A VPA that changes CPU and memory requests fights an HPA that scales on CPU and memory utilization, because utilization is measured against those same requests: the VPA raises the request, utilization drops, the HPA removes pods, utilization climbs, and so on. So here:

* The **HPA scales on CPU only** (65-75% of the request). Request-serving Node.js work is CPU bound, and CPU tracks load closely.
* The **VPA controls memory only** (`controlledResources: [memory]`), in `InPlaceOrRecreate` mode. Memory is a poor HPA signal for Node.js anyway, since V8 doesn't hand freed heap back, so memory-based scale-down rarely happens.
* CPU has a request and no limit, which avoids CFS throttling latency; memory has limit = request, and the VPA keeps that ratio.
* `NODE_OPTIONS=--max-old-space-size-percentage=75` sizes the V8 heap from the container's memory limit. Without it Node picks a 259 MiB heap inside a 256 MiB container and gets OOM-killed instead of collecting garbage; with it the heap is 195 MiB and follows the VPA.
* V8 sets its heap size at startup, so `resizePolicy` restarts the container (not the pod) on a memory resize; CPU resizes need no restart.
* HPA behavior scales up fast (double or +2 pods every 30 s) and down slowly (5-minute window, at most half the pods per minute).

To see what the VPA would do to CPU as well without letting it act, add a second VPA with `updateMode: "Off"` and `controlledResources: [cpu]` pointing at the same Deployment, and read its recommendation.

## Hardening

* Pods run as UID 1000 with a read-only root filesystem, no capabilities, no privilege escalation and the RuntimeDefault seccomp profile; namespaces enforce the `restricted` Pod Security Standard. `/tmp` is an `emptyDir`. Prisma's `migrate deploy` in the entrypoint works under these settings.
* Service account tokens are not mounted; no workload talks to the API server.
* Probes: a startup probe (up to 2 minutes, covering migrations), then liveness (`/healthz`, or gRPC health service `liveness`, which never touches the database) and readiness (`/readyz`, or the default gRPC health service, which checks the database).
* Rolling updates never drop below the current replica count (`maxUnavailable: 0`), a `preStop` sleep lets endpoints drain, and a PodDisruptionBudget allows one pod at a time to be evicted.
* Pods spread across zones and nodes (`topologySpreadConstraints`).
* Generated ConfigMaps and Secrets carry a content hash, so a config change rolls the pods that use it.

## Known limits

* **gRPC load balancing.** The gateway keeps one long-lived HTTP/2 connection to each service's ClusterIP, so pods the HPA adds to a backend get no traffic from gateway pods that were already connected. Either run a mesh that balances per request (Istio, Linkerd, Cilium) or set `grpc.max_connection_age_ms` on the services' gRPC servers so clients reconnect periodically.
* The gateway's `/readyz` fails when any backend is down, which takes every gateway pod out of rotation at once. That keeps errors explicit, but you may prefer readiness on the gateway alone and per-field errors for the failing backend.
