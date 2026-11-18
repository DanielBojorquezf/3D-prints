# OrcaSlicer only ships Linux AppImages built on Ubuntu 24.04 (glibc 2.39), so both stages use it.
ARG ORCA_VERSION=2.5.1

FROM ubuntu:24.04 AS certs
# Trust an extra CA when the build machine intercepts TLS (Avast, a proxy).
# docker/certs/extra-ca.pem is local and gitignored. Public CI does not need it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
COPY docker/certs /tmp/certs
RUN if [ -s /tmp/certs/extra-ca.pem ]; then \
      cp /tmp/certs/extra-ca.pem /usr/local/share/ca-certificates/extra-ca.crt \
      && update-ca-certificates; \
    fi

FROM certs AS orca
ARG ORCA_VERSION
WORKDIR /opt
# Official release from https://github.com/OrcaSlicer/OrcaSlicer/releases (pinned).
RUN curl -fsSL -o orca.AppImage \
      "https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v${ORCA_VERSION}/OrcaSlicer_Linux_AppImage_Ubuntu2404_V${ORCA_VERSION}.AppImage" \
    && chmod +x orca.AppImage \
    && ./orca.AppImage --appimage-extract > /dev/null \
    && mv squashfs-root orca \
    && rm orca.AppImage

FROM certs AS runtime
ARG ORCA_VERSION
ENV DEBIAN_FRONTEND=noninteractive
# Runtime libraries for the OrcaSlicer CLI (GTK/WebKit are linked even in headless mode) and xvfb.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      python3.12 python3.12-venv \
      xvfb xauth \
      libgtk-3-0t64 libwebkit2gtk-4.1-0 libgl1 libegl1 libglu1-mesa libgstreamer1.0-0 \
      libgstreamer-plugins-base1.0-0 libsoup-3.0-0 libsecret-1-0 libosmesa6 locales \
    && rm -rf /var/lib/apt/lists/* \
    && sed -i 's/# en_US.UTF-8/en_US.UTF-8/' /etc/locale.gen && locale-gen

COPY --from=ghcr.io/astral-sh/uv:0.13.8 /uv /uvx /bin/
COPY --from=orca /opt/orca /opt/orca

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_SYSTEM_CERTS=1 \
    UV_PYTHON=/usr/bin/python3.12 \
    UV_PYTHON_DOWNLOADS=never \
    SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt \
    PYTHONUNBUFFERED=1 \
    LANG=en_US.UTF-8 \
    ORCA_SLICER_BIN=/opt/orca/AppRun \
    ORCA_SLICER_VERSION=${ORCA_VERSION} \
    PATH="/app/.venv/bin:$PATH"

ARG PRINTLAB_GIT_URL=""

COPY services/worker/pyproject.toml services/worker/uv.lock services/worker/README.md ./
RUN uv sync --frozen --no-dev --no-install-project
COPY services/worker/src ./src
COPY services/worker/profiles ./profiles
RUN uv sync --frozen --no-dev \
    && if [ -n "$PRINTLAB_GIT_URL" ]; then \
         uv pip install --python .venv/bin/python "printlab @ ${PRINTLAB_GIT_URL}"; \
       fi

ENV WORKER_PROFILES_DIR=/app/profiles

CMD ["worker", "run"]
