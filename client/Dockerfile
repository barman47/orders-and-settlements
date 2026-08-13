# Development image, selected by docker-compose.dev.yml: the Vite dev server
# with HMR, in place of the built bundle behind nginx.
FROM node:22-alpine AS dev

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Port 80 so the 8080:80 mapping in the base compose file reaches the dev
# server, which keeps http://localhost:8080 as the one URL in either mode.
# --host publishes on 0.0.0.0; the default binding is unreachable from outside.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "80"]

# The client is a static bundle: build it, then hand the output to nginx, which
# also fronts the API so the browser sees a single origin.
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# tsc -b, then vite build. No VITE_* values are needed: the app calls /api/v1
# relatively and nginx proxies it, so nothing about the API is baked in here.
RUN npm run build

FROM nginx:1.27-alpine AS runtime

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
