#!/usr/bin/env bash
# Crea un workspace con los repos indicados, para usarlo con workspace-mcp.
#
# Uso: ./scripts/ws-create.sh <nombre> <repo-url>...
#
# Ejemplo: ./scripts/ws-create.sh phinx https://github.com/LucianoMocchegiani/agent-runtime
#
# Variables de entorno:
#   WORKSPACE_BASE_DIR   donde se crean los workspaces (default: /workspace)
#
# El script NO crea el servicio Docker: el compose del workspace-mcp se agrega a mano
# apuntando a <base>/<nombre> como WORKSPACE_MCP_HOST_DIR.
set -euo pipefail

BASE_DIR="${WORKSPACE_BASE_DIR:-/workspace}"

if [ $# -lt 2 ]; then
  echo "Uso: $0 <nombre> <repo-url>..."
  exit 1
fi

name="$1"; shift
WS_DIR="$BASE_DIR/$name"

if [ -e "$WS_DIR" ]; then
  echo "Error: $WS_DIR ya existe"
  exit 1
fi

mkdir -p "$WS_DIR"

repos=""
for url in "$@"; do
  repo_name="$(basename "$url" .git)"
  echo "Clonando $repo_name..."
  git clone --depth 1 "$url" "$WS_DIR/$repo_name"
  repos="$repos- [$repo_name](./$repo_name/)"$'\n'
done

cat > "$WS_DIR/README.md" <<EOF
# Workspace: $name

Repos disponibles:

$repos
EOF

echo "Workspace creado en $WS_DIR"
