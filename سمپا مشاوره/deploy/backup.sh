#!/bin/bash
set -euo pipefail
umask 077
: "${CONSULT_DUMP_CONFIG:?path to private mongodump YAML config}" "${CONSULT_BACKUPS:?dedicated backup directory}" "${AGE_RECIPIENT:?public age recipient}"
mkdir -p "$CONSULT_BACKUPS"
work=$(mktemp "$CONSULT_BACKUPS/.running.XXXXXX")
trap 'rm -f -- "$work"' EXIT
mongodump --config="$CONSULT_DUMP_CONFIG" --archive --gzip | age -r "$AGE_RECIPIENT" > "$work"
test -s "$work"
mv "$work" "$CONSULT_BACKUPS/consult-$(date -u +%Y%m%dT%H%M%SZ).gz.age"
