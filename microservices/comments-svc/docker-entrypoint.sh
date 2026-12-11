#!/bin/sh
set -e

# Apply pending Prisma migrations before starting the service.
# Set DB_MIGRATE=false to run migrations separately (for example, from a Kubernetes Job).
if [ "${DB_MIGRATE:-true}" = "true" ]; then
  ./node_modules/.bin/prisma migrate deploy
fi

exec "$@"
