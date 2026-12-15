#!/usr/bin/env bash
# Exercise the same staged source as the compiler. Keep tests and database writes off the operator's install.
set -euo pipefail
cd "$(dirname "$0")/../.."
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
git -C internals/nougate archive HEAD .agents .claude .dockerignore Dockerfile NOTICE package.json apps/frontend/package.json | tar -C "$stage" -xf -
bun scripts/build/dawgster-gateway.ts "$stage/apps"
export DB_URL='' NOUGATE_HOME="$stage" CONFIG_FILE="$stage/config.json" NOUGATE_DB_PATH="$stage/test.db"
cd "$stage/apps/backend"
bun ./node_modules/typescript/bin/tsc --noEmit
bun test tests/unit
