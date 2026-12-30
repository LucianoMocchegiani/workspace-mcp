#!/usr/bin/env bash
# Crea un workspace: clona repos y genera README.md (indice) automaticamente.
# Uso: ./scripts/ws-create.sh <nombre> <repo-url>... [repo-url...]
# Ejemplo: ./scripts/ws-create.sh phinx https://github.com/LucianoMocchegiani/agent-runtime
#
# Variables de entorno:
#   WORKSPACE_BASE_DIR   donde se crean los workspaces (default: /srv/agent-sandbox)
#
# El script NO crea el servicio Docker: el compose del workspace-mcp se agrega a mano
# apuntando a <base>/<nombre> como WORKSPACE_MCP_HOST_DIR.
set -euo pipefail

BASE_DIR="${WORKSPACE_BASE_DIR:-/srv/agent-sandbox}"

if [ $# -lt 2 ]; then
  echo "Uso: $0 <nombre> <repo-url>..."
  exit 1
fi

NAME="$1"; shift
WS_DIR="$BASE_DIR/$NAME"

if [ -d "$WS_DIR" ]; then
  echo "Error: $WS_DIR ya existe." >&2
  exit 1
fi

mkdir -p "$WS_DIR"

repos=""
for url in "$@"; do
  repo_name="$(basename "$url" .git)"
  echo "Clonando $repo_name..."
  git clone --depth 1 "$url" "$WS_DIR/$repo_name"
  repos="$repos- [$repo_name](./$repo_name/)\n"
done

cat > "$WS_DIR/README.md" <<EOF
# Workspace: $NAME

Repos disponibles:

$repos
EOF

echo "Listo: $WS_DIR"
echo "Siguiente paso: agregar el servicio en docker-compose.yml con"
echo "  WORKSPACE_MCP_HOST_DIR=$WS_DIR"
