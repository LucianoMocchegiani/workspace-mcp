#!/usr/bin/env bash
set -euo pipefail

WORKSPACE_BASE_DIR="${WORKSPACE_BASE_DIR:-/workspace}"

if [ $# -lt 1 ]; then
    echo "Usage: $0 <repo-url>... " >&2
    exit 1
fi

mkdir -p "$WORKSPACE_BASE_DIR"
# autoinstalación: el script vive en la raíz del workspace a partir de la primera corrida
if [ ! -f "$WORKSPACE_BASE_DIR/ws-create.sh" ]; then
    cp "$0" "$WORKSPACE_BASE_DIR/ws-create.sh"
    chmod +x "$WORKSPACE_BASE_DIR/ws-create.sh"
fi

if [ ! -f "$WORKSPACE_BASE_DIR/README.md" ]; then
    printf '# Workspace\n\n## Nota para la IA\n\nSi creás o clonás un repo en este workspace, indexalo en este README con el mismo formato del resto: `- [nombre](./nombre/)` seguido de una breve descripción de qué es el proyecto.\n\n## Repos disponibles:\n' > "$WORKSPACE_BASE_DIR/README.md"
fi

for url in "$@"; do
    repo="$(basename "$url" .git)"
    if [ -d "$WORKSPACE_BASE_DIR/$repo" ]; then
        echo "Skip: $repo already exists in workspace"
        continue
    fi
    echo "Cloning $url into $WORKSPACE_BASE_DIR/$repo"
    git clone --depth 1 "$url" "$WORKSPACE_BASE_DIR/$repo"
    printf -- '- [%s](./%s/)\n\n' "$repo" "$repo" >> "$WORKSPACE_BASE_DIR/README.md"

done
