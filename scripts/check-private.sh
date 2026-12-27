#!/bin/bash
# Nothing private in the files or in the history: gitleaks looks for keys, check-private.mjs for personal paths and, with
# --names, for the names of a list kept outside the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
gitleaks dir --no-banner --redact .
gitleaks git --no-banner --redact .
node scripts/check-private.mjs "$@"
