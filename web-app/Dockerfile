FROM node:24-alpine AS build

WORKDIR /usr/share/web-app

COPY package.json package-lock.json ./

RUN npm ci

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src

RUN npm run build

# Static files only: nginx, as a non-root user, on port 8080
FROM nginxinc/nginx-unprivileged:1.31-alpine

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /usr/share/web-app/dist /usr/share/nginx/html

EXPOSE 8080
