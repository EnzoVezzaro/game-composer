# Reproducible Linux packaging environment for Kitty desktop (item 213).
# Build natively on linux/arm64, or on linux/amd64 through binfmt/QEMU.
FROM node:22-bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates git python3 \
      fakeroot dpkg-dev rpm file \
      xvfb x11-apps imagemagick \
      libgtk-3-0 libnss3 libxss1 libasound2 libatk1.0-0 libatk-bridge2.0-0 \
      libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
      libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libfuse2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build
COPY build-inner.sh electron-builder.yml /build/
RUN chmod +x /build/build-inner.sh
