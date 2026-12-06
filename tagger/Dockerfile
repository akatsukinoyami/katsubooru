# Debian, not Alpine: onnxruntime-node ships glibc binaries. Mesa Vulkan: for TAGGER_EP=webgpu on an AMD/Intel GPU.
FROM oven/bun:1.4
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg mesa-vulkan-drivers && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY server.ts ocr.ts ./
ENV MODELS_DIR=/models
CMD ["bun", "server.ts"]
