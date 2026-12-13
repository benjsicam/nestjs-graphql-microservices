FROM node:24-alpine AS build

WORKDIR /usr/share/api-gateway

COPY package.json package-lock.json ./

RUN npm ci

COPY tsconfig.json tsconfig.build.json nest-cli.json .swcrc ./
COPY src ./src

RUN npm run build && npm prune --omit=dev

FROM node:24-alpine

WORKDIR /usr/share/api-gateway

COPY --from=build /usr/share/api-gateway/package.json ./
COPY --from=build /usr/share/api-gateway/node_modules ./node_modules
COPY --from=build /usr/share/api-gateway/dist ./dist

ENV NODE_ENV=production

EXPOSE 3000

USER node

CMD ["node", "dist/main.js"]
