#!/usr/bin/env bash
set -euo pipefail

WORKSPACE_BASE_DIR="${WORKSPACE_BASE_DIR:-/workspace}"

mkdir -p "$WORKSPACE_BASE_DIR"

# Copia el script y el README base al workspace en cada arranque del container.
# Si el usuario ya los tiene, no se pisan.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -f "$WORKSPACE_BASE_DIR/ws-create.sh" ]; then
    cp "$SCRIPT_DIR/ws-create.sh" "$WORKSPACE_BASE_DIR/ws-create.sh"
    chmod +x "$WORKSPACE_BASE_DIR/ws-create.sh"
fi
if [ ! -f "$WORKSPACE_BASE_DIR/README.md" ]; then
    printf '# Workspace\n\n## Nota para la IA\n\nSi creás o clonás un repo en este workspace, indexalo en este README con el mismo formato del resto: `- [nombre](./nombre/)` seguido de una breve descripción de qué es el proyecto.\n\n## Repos disponibles:\n' > "$WORKSPACE_BASE_DIR/README.md"
fi
