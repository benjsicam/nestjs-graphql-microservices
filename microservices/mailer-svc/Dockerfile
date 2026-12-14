FROM node:26-alpine AS build

WORKDIR /usr/share/mailer-svc

COPY package.json package-lock.json ./

RUN npm ci

COPY tsconfig.json tsconfig.build.json nest-cli.json .swcrc ./
COPY src ./src

RUN npm run build && npm prune --omit=dev

FROM node:26-alpine

ARG TARGETARCH=amd64
ARG GRPC_HEALTH_PROBE_VERSION=v0.4.64

ADD https://github.com/grpc-ecosystem/grpc-health-probe/releases/download/${GRPC_HEALTH_PROBE_VERSION}/grpc_health_probe-linux-${TARGETARCH} /bin/grpc_health_probe

RUN chmod +x /bin/grpc_health_probe

WORKDIR /usr/share/mailer-svc

COPY --from=build /usr/share/mailer-svc/package.json ./
COPY --from=build /usr/share/mailer-svc/node_modules ./node_modules
COPY --from=build /usr/share/mailer-svc/dist ./dist

ENV NODE_ENV=production

EXPOSE 50051

USER node

CMD ["node", "dist/main.js"]
