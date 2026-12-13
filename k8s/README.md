# Kubernetes manifests

Plain manifests composed with [Kustomize](https://kustomize.io/) (built into `kubectl`).

```
k8s/
├── base/                     # environment-agnostic
│   ├── kustomization.yaml
│   ├── network-policies.yaml # default-deny ingress, then gateway <- world, services <- gateway
│   ├── api-gateway/          # Deployment, Service, HTTPRoute, HPA, VPA, PDB, ServiceAccount, config.env
│   ├── users-svc/            # Deployment, Service, HPA, VPA, PDB, ServiceAccount, config.env
│   ├── posts-svc/
│   ├── comments-svc/
│   └── mailer-svc/
└── overlays/
    ├── dev/                  # namespace dev,  1-3 replicas per service
    ├── staging/              # namespace stg,  2-6 replicas
    └── prod/                 # namespace prod, 3-20 replicas
        ├── kustomization.yaml  # namespace, images, secrets, patches
        ├── namespace.yaml      # Pod Security "restricted" enforced
        ├── hpa-patch.yaml      # replica bounds
        ├── route-patch.yaml    # public hostname
        └── secrets/*.env.example
```

## Cluster prerequisites

* Kubernetes 1.35 or later (in-place pod resize is GA there; 1.33/1.34 have it as beta).
* [metrics-server](https://github.com/kubernetes-sigs/metrics-server), for the HorizontalPodAutoscalers.
* [Vertical Pod Autoscaler](https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler) 1.6 or later, for `InPlaceOrRecreate`.
* A [Gateway API](https://gateway-api.sigs.k8s.io/) implementation with a Gateway named `public` in `gateway-system` that has an `https` listener. TLS is terminated there (for example with cert-manager's Gateway support). Change `parentRefs` in `base/api-gateway/httproute.yaml` if yours is named differently.
* A CNI that enforces NetworkPolicy (Calico, Cilium, ...).

## Deploy

```bash
cd k8s/overlays/dev
for f in secrets/*.env.example; do cp "$f" "${f%.example}"; done   # then fill in the values
kustomize edit set image api-gateway=registry.example.com/nestjs-graphql-microservices/api-gateway:<tag>   # and the other images
kubectl apply -k .
```

`kubectl diff -k .` shows what would change first. The `.env` files are git-ignored. In production, an operator such as External Secrets or Sealed Secrets is a better source for the `database`, `cache`, `jwt` and `smtp` Secrets than files on disk.

Postgres and Redis are not part of these manifests: use managed services or their own operators/charts, and point the `database` and `cache` secrets at them.

## Resources and autoscaling

Starting requests, sized from what each service does (users-svc idles at about 55 MiB under a 256 MiB limit):

| Service      | CPU request | Memory (request = limit) | VPA memory range | Replicas dev / stg / prod |
|--------------|-------------|--------------------------|------------------|---------------------------|
| api-gateway  | 250m        | 384Mi                    | 256Mi - 1Gi      | 1-3 / 2-6 / 3-20          |
| users-svc    | 150m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| posts-svc    | 100m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| comments-svc | 100m        | 256Mi                    | 192Mi - 768Mi    | 1-3 / 2-4 / 3-12          |
| mailer-svc   | 50m         | 160Mi                    | 128Mi - 512Mi    | 1-2 / 2-3 / 2-4           |

The gateway gets the most CPU because it parses and validates every GraphQL query, verifies JWTs, hashes passwords with bcrypt and fans out to every service.

**Horizontal and vertical scaling split by resource.** A VPA that changes CPU and memory requests fights an HPA that scales on CPU and memory utilization, because utilization is measured against those same requests: the VPA raises the request, utilization drops, the HPA removes pods, utilization climbs, and so on. So here:

* The **HPA scales on CPU only** (65-75% of the request). Request-serving Node.js work is CPU bound, and CPU tracks load closely.
* The **VPA controls memory only** (`controlledResources: [memory]`), in `InPlaceOrRecreate` mode. Memory is a poor HPA signal for Node.js anyway, since V8 doesn't hand freed heap back, so memory-based scale-down rarely happens.
* CPU has a request and no limit, which avoids CFS throttling latency; memory has limit = request, and the VPA keeps that ratio.
* `NODE_OPTIONS=--max-old-space-size-percentage=75` sizes the V8 heap from the container's memory limit. Without it Node 24 picks a 259 MiB heap inside a 256 MiB container and gets OOM-killed instead of collecting garbage; with it the heap is 195 MiB and follows the VPA.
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
