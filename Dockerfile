# Build step: dev tools (vite, svelte) stay here, not in the final image.
FROM oven/bun:1.4-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Final image: Alpine ffmpeg is ~5x smaller than Debian's.
FROM oven/bun:1.4-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY drizzle drizzle
COPY src src
COPY --from=build /app/build build
ENV DATA_DIR=/app/data
