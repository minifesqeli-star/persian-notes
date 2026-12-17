#!/bin/bash
set -euo pipefail
: "${AGE_IDENTITY:?private key file}" "${CONSULT_DB_NAME:?source database name}"
[[ $CONSULT_DB_NAME =~ ^[A-Za-z0-9_-]+$ ]]
# Only restore to a fresh namespace on a disposable MongoDB on loopback.
name="restore_check_$(date +%s)_$RANDOM"
uri=mongodb://127.0.0.1:37019
age -d -i "$AGE_IDENTITY" "$1" | mongorestore --uri="$uri" --archive --gzip --nsInclude="$CONSULT_DB_NAME.*" --nsFrom="$CONSULT_DB_NAME.*" --nsTo="$name.*" --stopOnError
mongosh "$uri/$name" --quiet --eval 'if(!db.getCollectionNames().includes("consult_cases"))quit(1); printjson({database:db.getName(),cases:db.consult_cases.countDocuments()})'
