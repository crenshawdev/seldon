#!/usr/bin/env bash
set -euo pipefail

# The case lives in evals/prd-fresh-cadence/, so the repo is two levels up.
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# Toolshed started fresh on Cadence 6.0.0, its first design already E-01 and no REQUIREMENTS.md yet, and a confirmed brief.
mkdir -p .planning/seldon
cp -R "$repo/samples/prd-fresh-cadence/planning/." .planning/
cp "$repo/samples/brief.md" .planning/seldon/brief.md
