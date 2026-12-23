# syntax=docker/dockerfile:1

# --- Etapa 1: compila TypeScript a JavaScript ---
FROM node:22.17.0-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# --- Etapa 2: solo lo necesario para correr ---
FROM node:22.17.0-slim AS runtime
ENV NODE_ENV=production \
    AUTH_DIR=/app/auth \
    MEDIA_DIR=/app/media
# ffmpeg: convierte las notas de voz (OGG/Opus) a WAV, el único formato que acepta la transcripción síncrona.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
# Las carpetas de sesión y de fotos se crean con dueño `node` para que los volúmenes hereden ese permiso.
RUN mkdir -p /app/auth /app/media && chown node:node /app/auth /app/media
USER node
VOLUME ["/app/auth", "/app/media"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
