# Development image, selected by docker-compose.dev.yml. No build step: nodemon
# and ts-node run straight off the bind-mounted src.
FROM node:22-alpine AS dev

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# -L polls instead of waiting for inotify events, which bind mounts on Docker
# Desktop do not deliver. Without it nothing restarts when a file changes.
CMD ["npx", "nodemon", "-L", "-r", "tsconfig-paths/register", "src/app.ts"]

# The API. `npm run build` needs typescript and tsc-alias, so the toolchain
# lives in a build stage and only the emitted JS ships in the runtime image.
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

# tsc, then tsc-alias to rewrite the @app/* paths in build/.
RUN npm run build

# The client, built in its own stage so that Vite, React and the whole frontend
# toolchain stay out of the runtime image — only the static output ships.
FROM node:22-alpine AS client

WORKDIR /app/client

COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client ./
RUN npm run build

FROM node:22-alpine AS runtime

WORKDIR /app

# --omit=dev rather than NODE_ENV, so the runtime NODE_ENV stays a deployment
# choice: it decides whether the auth cookie is Secure/SameSite=None.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/build ./build

# Served by Express from the same origin as the API — see AppServer.clientMiddleware.
# The path matches CLIENT_BUILD_DIR, which is resolved from the working directory.
COPY --from=client /app/client/dist ./client/dist

# Documentation only. Cloud Run injects PORT (8080 by default) and config.ts
# reads it, so the container listens on whatever it is given.
EXPOSE 8080

USER node

CMD ["node", "./build/src/app.js"]
