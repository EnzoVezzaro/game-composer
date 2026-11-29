# Real-Linux launch/screenshot environment for the built AppImage and .deb.
FROM debian:bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates file procps xdg-utils zlib1g zlib1g-dev x11-utils \
      python3 python3-yaml python3-jsonschema \
      xvfb x11-apps imagemagick \
      libgtk-3-0 libnss3 libxss1 libasound2 libatk1.0-0 libatk-bridge2.0-0 \
      libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
      libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libfuse2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /verify
COPY verify-inner.sh /verify/verify-inner.sh
RUN chmod +x /verify/verify-inner.sh
