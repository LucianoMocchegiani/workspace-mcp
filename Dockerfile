FROM mcr.microsoft.com/playwright:v1.66.0-noble AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src src
RUN npm run build

FROM mcr.microsoft.com/playwright:v1.66.0-noble

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist dist
COPY scripts/ws-create.sh scripts/ws-init.sh /usr/local/bin/

# La carpeta del host se monta en /workspace (ver docker-compose.yml).
ENV WORKSPACE_MCP_ROOTS=/workspace \
    WORKSPACE_MCP_HOST=0.0.0.0 \
    WORKSPACE_MCP_PORT=3020

EXPOSE 3020

# Los scripts se copian sin bit de ejecutable: pasarselos a bash como archivo evita "Permission denied".
CMD ["/bin/bash", "-c", "bash /usr/local/bin/ws-init.sh && exec node dist/index.js"]
