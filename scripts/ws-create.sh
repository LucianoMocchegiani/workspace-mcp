#!/usr/bin/env bash
set -euo pipefail

# Creates a shared workspace: clones repos directly into WORKSPACE_BASE_DIR
# and keeps an index README.md at the root. Idempotent: existing repos are
# skipped and new entries are appended to the README (never overwritten).
# On first run it also installs itself at the workspace root as ws-create.sh
# so subsequent runs use that copy by default.

WORKSPACE_BASE_DIR="${WORKSPACE_BASE_DIR:-/workspace}"

if [ $# -lt 1 ]; then
    echo "Usage: $0 <repo-url>..." >&2
    exit 1
fi

SELF_INSTALLED="${WORKSPACE_BASE_DIR}/ws-create.sh"
if [ ! -f "$SELF_INSTALLED" ] && [ "$0" != "$SELF_INSTALLED" ]; then
    cp -- "$0" "$SELF_INSTALLED"
    echo "Installed script at $SELF_INSTALLED"
fi

if [ ! -f "${WORKSPACE_BASE_DIR}/README.md" ]; then
    cat > "${WORKSPACE_BASE_DIR}/README.md" <<EOF
# Workspace

Repos disponibles:

> Nota para la IA: si clonás o creás un repo en este workspace, indexalo acá con el formato \`- [nombre](./nombre/)\` seguido de una breve descripción.
EOF
fi

for url in "$@"; do
    repo="$(basename "$url" .git)"
    repo_path="${WORKSPACE_BASE_DIR}/${repo}"
    if [ -d "$repo_path" ]; then
        echo "Skip: $repo already exists in workspace"
        continue
    fi
    echo "Cloning $url into $repo_path"
    git clone --depth 1 "$url" "$repo_path"
    printf -- '- [%s](./%s/)\n\n' "$repo" "$repo" >> "${WORKSPACE_BASE_DIR}/README.md"
done
