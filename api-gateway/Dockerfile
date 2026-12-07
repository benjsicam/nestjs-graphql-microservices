FROM node:24-alpine AS build

WORKDIR /usr/share/api-gateway

COPY dist package.json package-lock.json ./

RUN npm ci --omit=dev

FROM node:24-alpine

WORKDIR /usr/share/api-gateway

COPY --from=build /usr/share/api-gateway .

EXPOSE 3000

CMD ["node", "main.js"]
