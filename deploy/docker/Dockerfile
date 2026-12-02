# ==============================================================================
# ateng-solid-admin-web-vben 极简多阶段构建 Dockerfile（Monorepo -> Nginx Unprivileged）
# ==============================================================================
ARG BASE_IMAGE_REGISTRY=docker.io
ARG BASE_NGINX_IMAGE=ghcr.io/atengk/nginx-unprivileged:1.30-alpine
ARG PNPM_REGISTRY=https://registry.npmjs.org
ARG PNPM_VERSION=12.18.0

FROM --platform=$BUILDPLATFORM ${BASE_IMAGE_REGISTRY}/library/node:22-alpine AS builder

ARG PNPM_REGISTRY
ARG PNPM_VERSION

ENV CI="true" \
    PNPM_HOME="/pnpm" \
    PATH="/pnpm:${PATH}" \
    NODE_OPTIONS="--max-old-space-size=8192"

WORKDIR /workspace

RUN npm --registry="${PNPM_REGISTRY}" install -g "pnpm@${PNPM_VERSION}" \
    && pnpm config set registry "${PNPM_REGISTRY}"

# Monorepo 安装阶段需要运行 postinstall stub，须先拷贝工作区清单与内部包源码
COPY . ./
RUN pnpm install --frozen-lockfile --registry="${PNPM_REGISTRY}" \
    && pnpm run build

# 运行阶段：复用 deploy-templates 非特权 Nginx 基础镜像（UID 101、端口 8080）
# hadolint ignore=DL3006
FROM ${BASE_NGINX_IMAGE}

LABEL org.opencontainers.image.title="ateng-solid-admin-web-vben" \
      org.opencontainers.image.description="ateng-solid 企业级多租户管理后台 VBen 生态版" \
      org.opencontainers.image.licenses="Apache-2.0"

ENV API_UPSTREAM=http://127.0.0.1:28100 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM$

USER root

COPY deploy/docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=builder --chown=101:101 /workspace/apps/web-solid/dist /usr/share/nginx/html

USER 101

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
