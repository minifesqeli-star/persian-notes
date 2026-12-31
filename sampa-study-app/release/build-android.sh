#!/usr/bin/env bash
# Build the same commit with the SAME owner-held Android key every release.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${STUDY_SIGNING_STORE:?Set absolute path to the existing protected release keystore}"
: "${STUDY_SIGNING_PASS_FILE:?Set absolute path to the existing protected password file}"
[[ -f "$STUDY_SIGNING_STORE" && -f "$STUDY_SIGNING_PASS_FILE" ]]
# A stable package, signer and strictly increasing versionCode are REQUIRED.
# No private keys are ever included in this repository.
api="${STUDY_API_BASE:-https://focus.sampastudy.ir}"
[[ "$api" == https://* ]] || { echo "HTTPS API required" >&2; exit 1; }
commit="${STUDY_BUILD_COMMIT:-$(git rev-parse HEAD 2>/dev/null || true)}"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || { echo "Provide exact 40-character STUDY_BUILD_COMMIT" >&2; exit 1; }
python3 tools/table-full/release_gate.py
flutter pub get --enforce-lockfile
flutter analyze --no-fatal-infos
flutter test --no-pub
(cd server && python3 -m unittest discover -s tests -v)
flutter build apk --release --no-pub --target-platform android-arm64 \
  "--dart-define=STUDY_API_BASE=$api" "--dart-define=STUDY_BUILD_COMMIT=$commit"
apk="build/app/outputs/flutter-apk/app-release.apk"
[[ -s "$apk" ]]
apksigner verify --verbose --print-certs "$apk"
actual="$(apksigner verify --print-certs "$apk" | awk -F': ' '/certificate SHA-256 digest/{print $2;exit}')"
expected="3c4444e460ba5db6faabe3e633adfdc0723acd48614cfe5d69c9cf9d8d392af1"
[[ "${actual,,}" == "$expected" ]] || { echo "Refusing release: Android signing certificate mismatch" >&2; exit 1; }
sha256sum "$apk"
echo "Verified source commit $commit"
