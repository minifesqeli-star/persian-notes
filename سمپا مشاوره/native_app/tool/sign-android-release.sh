#!/usr/bin/env bash
# Sign a CI candidate using the owner's private, persistent release keystore.
# Neither this script nor GitHub Actions receives or commits any private key.
set -euo pipefail
: "${SAMPA_SIGNING_DIR:?owner private signing directory required}"
: "${APKSIGNER_JAR:?official Android SDK apksigner.jar required}"
[[ $# == 2 ]] || { echo 'Usage: sign-android-release.sh input.apk output.apk' >&2; exit 2; }
input="$1"; output="$2"
[[ -f "$input" && ! -e "$output" && "$input" != "$output" ]] || { echo 'Input must exist and output must be new.' >&2; exit 2; }
key="$SAMPA_SIGNING_DIR/sampa-android-release-v031.p12"
pass="$SAMPA_SIGNING_DIR/keystore.pass"
expected='0dcf487c8c288cf1d273b9a0296ca175d58f1a4e40aa8743687863d6cc097420'
actual="$(keytool -list -v -keystore "$key" -storepass:file "$pass" -alias sampa-release | awk -F 'SHA256: ' '/SHA256: /{print tolower($2);exit}' | tr -d ':[:space:]')"
[[ "$actual" == "$expected" ]] || { echo 'Wrong release certificate. Refusing to sign.' >&2; exit 3; }
java -jar "$APKSIGNER_JAR" sign --ks "$key" --ks-type PKCS12 --ks-key-alias sampa-release --ks-pass "file:$pass" --v4-signing-enabled false --out "$output" "$input"
check="$(java -jar "$APKSIGNER_JAR" verify --verbose --print-certs "$output")"
printf '%s\n' "$check"
[[ "$(printf '%s\n' "$check" | grep -c '^Number of signers: 1$')" == 1 ]] || { echo 'Unexpected signer count.' >&2; exit 4; }
[[ "$(printf '%s\n' "$check" | awk -F ': ' '/certificate SHA-256 digest/{print tolower($NF);exit}')" == "$expected" ]] || { echo 'Unexpected signature.' >&2; exit 4; }
sha256sum "$output"
