FROM node:24-alpine AS build

WORKDIR /usr/share/comments-svc

COPY dist package.json package-lock.json ./

RUN npm ci --omit=dev

FROM node:24-alpine

ADD https://github.com/grpc-ecosystem/grpc-health-probe/releases/download/v0.4.63/grpc_health_probe-linux-amd64 /bin/grpc_health_probe

RUN chmod +x /bin/grpc_health_probe

WORKDIR /usr/share/comments-svc

COPY --from=build /usr/share/comments-svc .

EXPOSE 50051

CMD ["node", "main.js"]
